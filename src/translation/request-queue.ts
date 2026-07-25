import { HttpError } from "@/platform/http"
import { TranslationCancelledError } from "@/translation/cancellation"

interface QueueOptions {
  rate: number
  capacity: number
  maxRetries?: number
  baseRetryDelayMs?: number
}

interface QueueTask<T> {
  key: string
  execute: (signal: AbortSignal) => Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
  readyAt: number
  retries: number
  rateLimitRetries: number
  controller?: AbortController
  externalSignal?: AbortSignal
  externalAbortHandler?: () => void
  maxRetries?: number
}

interface RetryableAPIError {
  status: number | undefined
  responseHeaders: Record<string, string>
  retryable: boolean
}

function apiErrorDetails(error: unknown): RetryableAPIError | undefined {
  if (error instanceof HttpError) {
    return {
      status: error.status,
      responseHeaders: error.responseHeaders,
      retryable: error.status === undefined || error.status === 408 || error.status === 429 || (error.status ?? 0) >= 500,
    }
  }
  if (typeof error !== "object" || error === null || !("statusCode" in error)) return undefined
  const statusCode = typeof error.statusCode === "number" ? error.statusCode : undefined
  const rawHeaders = "responseHeaders" in error ? error.responseHeaders : undefined
  const responseHeaders = typeof rawHeaders === "object" && rawHeaders !== null
    ? Object.fromEntries(Object.entries(rawHeaders).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ).map(([key, value]) => [key.toLowerCase(), value]))
    : {}
  const retryable = "isRetryable" in error && typeof error.isRetryable === "boolean"
    ? error.isRetryable
    : statusCode === undefined || statusCode === 408 || statusCode === 429 || (statusCode ?? 0) >= 500
  return { status: statusCode, responseHeaders, retryable }
}

function retryAfterMs(error: RetryableAPIError): number | undefined {
  const value = error.responseHeaders["retry-after"]
  if (!value) return undefined
  const seconds = Number.parseFloat(value)
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now())
}

export class RequestQueue {
  private waiting: Array<QueueTask<unknown>> = []
  private running = new Set<QueueTask<unknown>>()
  private inFlight = new Map<string, Promise<unknown>>()
  private tokens: number
  private lastRefill = Date.now()
  private pausedUntil = 0
  private timer: number | undefined

  constructor(private readonly options: QueueOptions) {
    this.tokens = options.capacity
  }

  enqueue<T>(
    key: string,
    execute: (signal: AbortSignal) => Promise<T>,
    externalSignal?: AbortSignal,
    taskOptions?: { maxRetries?: number },
  ): Promise<T> {
    const duplicate = this.inFlight.get(key)
    if (duplicate) return duplicate as Promise<T>
    if (externalSignal?.aborted) return Promise.reject(new TranslationCancelledError())

    let resolve!: (value: T) => void
    let reject!: (error: unknown) => void
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
      resolve = resolvePromise
      reject = rejectPromise
    })
    const task: QueueTask<T> = {
      key,
      execute,
      resolve,
      reject,
      readyAt: Date.now(),
      retries: 0,
      rateLimitRetries: 0,
      externalSignal,
      maxRetries: taskOptions?.maxRetries,
    }
    const taskAsUnknown = task as QueueTask<unknown>
    this.waiting.push(taskAsUnknown)
    this.inFlight.set(key, promise)
    if (externalSignal) {
      taskAsUnknown.externalAbortHandler = () => this.cancelTask(taskAsUnknown)
      externalSignal.addEventListener("abort", taskAsUnknown.externalAbortHandler, { once: true })
    }
    promise.then(
      () => this.release(taskAsUnknown),
      () => this.release(taskAsUnknown),
    )
    this.schedule()
    return promise
  }

  cancelAll(): void {
    const error = new TranslationCancelledError()
    for (const task of this.waiting.splice(0)) task.reject(error)
    for (const task of this.running) {
      task.controller?.abort(error)
      task.reject(error)
    }
    this.running.clear()
    this.schedule()
  }

  private release(task: QueueTask<unknown>): void {
    if (this.inFlight.get(task.key)) this.inFlight.delete(task.key)
    if (task.externalSignal && task.externalAbortHandler) {
      task.externalSignal.removeEventListener("abort", task.externalAbortHandler)
      task.externalAbortHandler = undefined
    }
  }

  private cancelTask(task: QueueTask<unknown>): void {
    const waitingIndex = this.waiting.indexOf(task)
    if (waitingIndex >= 0) this.waiting.splice(waitingIndex, 1)
    if (this.running.delete(task)) task.controller?.abort(new TranslationCancelledError())
    task.reject(new TranslationCancelledError())
    this.schedule()
  }

  private refill(): void {
    const now = Date.now()
    this.tokens = Math.min(
      this.options.capacity,
      this.tokens + ((now - this.lastRefill) / 1000) * this.options.rate,
    )
    this.lastRefill = now
  }

  private schedule(): void {
    if (this.timer !== undefined) window.clearTimeout(this.timer)
    this.timer = undefined
    this.refill()
    this.waiting.sort((a, b) => a.readyAt - b.readyAt)
    const now = Date.now()

    while (this.tokens >= 1 && now >= this.pausedUntil) {
      const next = this.waiting[0]
      if (!next || next.readyAt > now) break
      this.waiting.shift()
      this.tokens -= 1
      this.running.add(next)
      void this.executeTask(next)
    }

    const next = this.waiting[0]
    if (!next) return
    const tokenDelay = this.tokens >= 1 ? 0 : Math.ceil(((1 - this.tokens) / this.options.rate) * 1000)
    const delay = Math.max(0, next.readyAt - now, this.pausedUntil - now, tokenDelay)
    this.timer = window.setTimeout(() => this.schedule(), delay)
  }

  private async executeTask(task: QueueTask<unknown>): Promise<void> {
    const controller = new AbortController()
    task.controller = controller
    try {
      if (task.externalSignal?.aborted) throw new TranslationCancelledError()
      const result = await task.execute(controller.signal)
      task.resolve(result)
    } catch (error) {
      if (controller.signal.aborted || task.externalSignal?.aborted) {
        task.reject(new TranslationCancelledError())
      } else if (this.shouldRetry(task, error)) {
        const now = Date.now()
        const details = apiErrorDetails(error)
        if (details?.status === 429) {
          const pause = retryAfterMs(details) ?? Math.min(60000, 5000 * 2 ** task.rateLimitRetries)
          task.rateLimitRetries += 1
          this.pausedUntil = Math.max(this.pausedUntil, now + pause)
          task.readyAt = this.pausedUntil
          this.tokens = Math.min(this.tokens, 1)
        } else {
          task.readyAt = now + (this.options.baseRetryDelayMs ?? 1000) * 2 ** task.retries
          task.retries += 1
        }
        this.waiting.push(task)
      } else {
        const details = apiErrorDetails(error)
        if (details && [401, 403, 404].includes(details.status ?? 0)) {
          for (const waitingTask of this.waiting.splice(0)) waitingTask.reject(error)
        }
        task.reject(error)
      }
    } finally {
      task.controller = undefined
      this.running.delete(task)
      this.schedule()
    }
  }

  private shouldRetry(task: QueueTask<unknown>, error: unknown): boolean {
    const details = apiErrorDetails(error)
    if (!details?.retryable) return false
    if (details.status === 429) return task.rateLimitRetries < 8
    return task.retries < (task.maxRetries ?? this.options.maxRetries ?? 2)
  }
}
