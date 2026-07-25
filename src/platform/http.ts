export interface HttpRequestOptions {
  url: string
  method?: "GET" | "POST"
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
  signal?: AbortSignal
}

export interface HttpResponse {
  status: number
  statusText: string
  headers: Record<string, string>
  text: string
  finalUrl: string
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly responseHeaders: Record<string, string> = {},
  ) {
    super(message)
    this.name = "HttpError"
  }
}

export function parseResponseHeaders(rawHeaders: string): Record<string, string> {
  const headers: Record<string, string> = {}
  for (const line of rawHeaders.split(/\r?\n/)) {
    const separator = line.indexOf(":")
    if (separator <= 0) continue
    headers[line.slice(0, separator).trim().toLowerCase()] = line.slice(separator + 1).trim()
  }
  return headers
}

export async function request(options: HttpRequestOptions): Promise<HttpResponse> {
  if (options.signal?.aborted) throw options.signal.reason ?? new DOMException("Aborted", "AbortError")

  return await new Promise<HttpResponse>((resolve, reject) => {
    let settled = false
    let abortRequest = () => {}
    const abort = () => abortRequest()
    const settle = (callback: () => void) => {
      if (settled) return
      settled = true
      options.signal?.removeEventListener("abort", abort)
      callback()
    }

    const requestHandle = GM.xmlHttpRequest({
      method: options.method ?? "GET",
      url: options.url,
      headers: options.headers,
      data: options.body,
      timeout: options.timeoutMs ?? 30000,
      onload(response) {
        const headers = parseResponseHeaders(response.responseHeaders ?? "")
        const result: HttpResponse = {
          status: response.status,
          statusText: response.statusText,
          headers,
          text: response.responseText,
          finalUrl: response.finalUrl,
        }
        if (response.status >= 200 && response.status < 300) {
          settle(() => resolve(result))
        } else {
          settle(() =>
            reject(
              new HttpError(
                `HTTP ${response.status} ${response.statusText}`,
                response.status,
                headers,
              ),
            ),
          )
        }
      },
      onerror(response) {
        settle(() => reject(new HttpError(response.error || "网络请求失败")))
      },
      ontimeout() {
        settle(() => reject(new HttpError("翻译请求超时")))
      },
      onabort() {
        settle(() => reject(new DOMException("Aborted", "AbortError")))
      },
    })

    abortRequest = () => requestHandle.abort()
    options.signal?.addEventListener("abort", abort, { once: true })
  })
}
