import { isProviderConfigured } from "@/config/providers"
import type {
  Config,
  SourceLanguageCode,
  TranslationTextFormat,
  WebPagePromptContext,
} from "@/config/types"
import { isNoTranslationSentinel, parseBatchResult } from "@/providers/prompts"
import { createProvider, createProviderFromConfig } from "@/providers/registry"
import {
  providerCacheIdentity,
  providerCacheIdentityForId,
  providerRuntimeIdentity,
  providerRuntimeIdentityForId,
  type TranslationProvider,
} from "@/providers/types"
import { TranslationCache } from "@/translation/cache"
import { SummaryCache } from "@/translation/summary-cache"
import { isTranslationCancelledError } from "@/translation/cancellation"
import { sha256 } from "@/translation/hash"
import { RequestQueue } from "@/translation/request-queue"
import { normalizeForComparison, prepareTranslationText } from "@/translation/text"
import { getOrCreateWebPageContext } from "@/translation/page-context"
import { ISO6393_TO_6391 } from "@/translation/language-codes"
import {
  detectLanguageLocally,
  getPageLanguageSample,
  LLM_LANGUAGE_TEXT_LIMIT,
  resolvePageLanguage,
  type LanguageDetectionResult,
} from "@/translation/language-detection"

const SMALL_TEXT_MAX_CHARACTERS = 120

const TRANSLATION_SOURCE_LANGUAGES = new Set([
  "ar", "de", "en", "es", "fr", "hi", "id", "it", "ja", "ko", "nl", "pl", "pt", "ru",
  "th", "tr", "uk", "vi", "zh-TW",
])

interface PendingBatchItem {
  cacheKey: string
  text: string
  format: TranslationTextFormat
  sessionId: string
  signal: AbortSignal
  context?: WebPagePromptContext
  resolve: (value: string) => void
  reject: (error: unknown) => void
}

export class TranslationService {
  private config: Config
  private provider: TranslationProvider
  private queue: RequestQueue
  private readonly cache = new TranslationCache()
  private readonly pendingBatches = new Map<string, PendingBatchItem[]>()
  private readonly batchTimers = new Map<string, number>()
  private readonly individualInFlight = new Map<string, Promise<string>>()
  private readonly summaryCache = new SummaryCache()
  private detectionProvider: TranslationProvider | undefined
  private detectedLanguage: LanguageDetectionResult | null = null
  private readonly detectionListeners = new Set<(
    result: LanguageDetectionResult | null,
  ) => void>()

  constructor(
    config: Config,
    private readonly contextFactory: () => WebPagePromptContext | Promise<WebPagePromptContext> = getOrCreateWebPageContext,
  ) {
    this.config = config
    this.provider = createProvider(config)
    this.detectionProvider = this.createDetectionProvider(config)
    this.queue = this.createQueue(config)
  }

  updateConfig(config: Config): void {
    const networkChanged =
      providerRuntimeIdentity(config) !== providerRuntimeIdentity(this.config) ||
      JSON.stringify(config.translate.customPromptsConfig) !== JSON.stringify(this.config.translate.customPromptsConfig) ||
      config.translate.enableAIContentAware !== this.config.translate.enableAIContentAware ||
      config.translate.requestQueueConfig.rate !== this.config.translate.requestQueueConfig.rate ||
      config.translate.requestQueueConfig.capacity !== this.config.translate.requestQueueConfig.capacity ||
      config.languageDetection.mode !== this.config.languageDetection.mode ||
      this.detectionProviderRuntimeIdentity(config) !== this.detectionProviderRuntimeIdentity(this.config)
    this.config = config
    this.provider = createProvider(config)
    this.detectionProvider = this.createDetectionProvider(config)
    if (networkChanged) {
      this.queue.cancelAll()
      this.queue = this.createQueue(config)
    }
  }

  onDetectedLanguageChange(
    listener: (result: LanguageDetectionResult | null) => void,
  ): () => void {
    this.detectionListeners.add(listener)
    listener(this.detectedLanguage)
    return () => {
      this.detectionListeners.delete(listener)
    }
  }

  get currentDetectedLanguage(): LanguageDetectionResult | null {
    return this.detectedLanguage
  }

  async detectPageLanguage(
    doc: Document = document,
    signal?: AbortSignal,
  ): Promise<LanguageDetectionResult> {
    const sample = getPageLanguageSample(doc)
    let detected = detectLanguageLocally(sample.text)
    if (this.config.languageDetection.mode === "llm" && this.detectionProvider?.detectLanguage) {
      const text = sample.text.replace(/\s+/g, " ").trim().slice(0, LLM_LANGUAGE_TEXT_LIMIT)
      if (text.length >= 10) {
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          try {
            const providerId = this.config.languageDetection.providerId
            const identity = providerId
              ? providerCacheIdentityForId(this.config, providerId)
              : "unconfigured"
            const key = `language-detection:${identity}:${text}`
            const code = await this.queue.enqueue(
              `${key}:${attempt}`,
              (queueSignal) => this.detectionProvider?.detectLanguage?.(text, queueSignal) ?? Promise.resolve(null),
              signal,
              { maxRetries: 0 },
            )
            if (code && code !== "und") {
              detected = { code, source: "llm" }
              break
            }
          } catch (error) {
            if (signal?.aborted || isTranslationCancelledError(error) ||
              (error instanceof Error && error.name === "AbortError")) throw error
          }
        }
      }
    }
    const result = resolvePageLanguage(sample, detected)
    this.detectedLanguage = result
    for (const listener of this.detectionListeners) listener(result)
    return result
  }

  async translate(
    text: string,
    format: TranslationTextFormat,
    sessionId: string,
    signal: AbortSignal,
  ): Promise<string> {
    const prepared = prepareTranslationText(text)
    if (!prepared) return ""
    const context = await this.getPromptContext(signal)
    const cacheKey = await this.createCacheKey(prepared, format, context)
    const cached = await this.cache.get(cacheKey)
    if (cached !== undefined) return cached

    const duplicate = this.individualInFlight.get(cacheKey)
    if (duplicate) return await duplicate

    const canBatch =
      this.provider.supportsBatch &&
      prepared.length <= SMALL_TEXT_MAX_CHARACTERS &&
      prepared.length <= this.config.translate.batchQueueConfig.maxCharactersPerBatch
    const promise = canBatch
      ? this.enqueueBatch({ cacheKey, text: prepared, format, sessionId, signal, context })
      : this.executeIndividual(cacheKey, prepared, format, signal, context)
    this.individualInFlight.set(cacheKey, promise)
    promise.then(
      () => this.individualInFlight.delete(cacheKey),
      () => this.individualInFlight.delete(cacheKey),
    )
    return await promise
  }

  cancelAll(): void {
    this.queue.cancelAll()
    for (const timer of this.batchTimers.values()) window.clearTimeout(timer)
    this.batchTimers.clear()
    for (const items of this.pendingBatches.values()) {
      for (const item of items) item.reject(new DOMException("Aborted", "AbortError"))
    }
    this.pendingBatches.clear()
  }

  async clearCache(): Promise<void> {
    this.summaryCache.clearMemory()
    await this.cache.clear()
  }

  private createDetectionProvider(config: Config): TranslationProvider | undefined {
    if (config.languageDetection.mode !== "llm" || !config.languageDetection.providerId) return undefined
    const provider = config.providers.find((item) => (
      item.id === config.languageDetection.providerId &&
      item.provider !== "deepl" &&
      isProviderConfigured(item)
    ))
    return provider ? createProviderFromConfig(provider) : undefined
  }

  private detectionProviderRuntimeIdentity(config: Config): string {
    const providerId = config.languageDetection.providerId
    return providerId ? providerRuntimeIdentityForId(config, providerId) : "unconfigured"
  }

  private createQueue(config: Config): RequestQueue {
    return new RequestQueue({
      rate: config.translate.requestQueueConfig.rate,
      capacity: config.translate.requestQueueConfig.capacity,
      maxRetries: 2,
      baseRetryDelayMs: 1000,
    })
  }

  private async createCacheKey(
    text: string,
    format: TranslationTextFormat,
    context?: WebPagePromptContext,
  ): Promise<string> {
    return await sha256(
      text,
      format,
      this.effectiveSourceLanguage(),
      this.config.language.targetCode,
      providerCacheIdentity(this.config),
      JSON.stringify(this.config.translate.customPromptsConfig),
      JSON.stringify(context ?? {}),
      this.config.translate.enableAIContentAware ? "summary-enabled" : "summary-disabled",
    )
  }

  private effectiveSourceLanguage(): SourceLanguageCode {
    if (this.config.language.sourceCode !== "auto") return this.config.language.sourceCode
    const code = this.detectedLanguage?.code
    if (!code || code === "und") return "auto"
    const locale = ISO6393_TO_6391[code]
    if (locale === "zh") return "zh-CN"
    return locale && TRANSLATION_SOURCE_LANGUAGES.has(locale)
      ? locale as SourceLanguageCode
      : "auto"
  }

  private async getPromptContext(signal: AbortSignal): Promise<WebPagePromptContext | undefined> {
    if (!this.provider.summarize) return undefined
    const context = await this.contextFactory()
    if (!this.config.translate.enableAIContentAware) return context
    const title = context.webTitle?.trim() ?? ""
    const content = context.webContent?.trim() ?? ""
    if (!title || !content) return context
    const key = await sha256(providerCacheIdentity(this.config), title, content)
    const cached = await this.summaryCache.get(key)
    if (cached !== undefined) return { ...context, webSummary: cached }
    try {
      const value = await this.queue.enqueue(
        `summary:${key}`,
        (queueSignal) => this.provider.summarize?.(title, content, queueSignal) ?? Promise.resolve(null),
        signal,
      )
      if (value) await this.summaryCache.set(key, value)
      return { ...context, webSummary: value }
    } catch (error) {
      if (isTranslationCancelledError(error) ||
        (error instanceof Error && error.name === "AbortError")) {
        throw error
      }
      return context
    }
  }

  private enqueueBatch(item: Omit<PendingBatchItem, "resolve" | "reject">): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const batchKey = `${item.sessionId}:${item.format}:${providerCacheIdentity(this.config)}`
      let items = this.pendingBatches.get(batchKey) ?? []
      const pendingCharacters = items.reduce((sum, entry) => sum + entry.text.length, 0)
      if (
        items.length > 0 &&
        (items.length >= this.config.translate.batchQueueConfig.maxItemsPerBatch ||
          pendingCharacters + item.text.length > this.config.translate.batchQueueConfig.maxCharactersPerBatch)
      ) {
        this.flushBatch(batchKey)
        items = []
      }
      const pendingItem: PendingBatchItem = { ...item, resolve, reject }
      items.push(pendingItem)
      this.pendingBatches.set(batchKey, items)
      const totalCharacters = items.reduce((sum, entry) => sum + entry.text.length, 0)
      if (
        items.length >= this.config.translate.batchQueueConfig.maxItemsPerBatch ||
        totalCharacters >= this.config.translate.batchQueueConfig.maxCharactersPerBatch
      ) {
        this.flushBatch(batchKey)
      } else if (!this.batchTimers.has(batchKey)) {
        this.batchTimers.set(
          batchKey,
          window.setTimeout(() => this.flushBatch(batchKey), 100),
        )
      }
    })
  }

  private flushBatch(batchKey: string): void {
    const timer = this.batchTimers.get(batchKey)
    if (timer !== undefined) window.clearTimeout(timer)
    this.batchTimers.delete(batchKey)
    const items = this.pendingBatches.get(batchKey)
    if (!items?.length) return
    this.pendingBatches.delete(batchKey)

    const liveItems = items.filter((item) => !item.signal.aborted)
    for (const item of items) {
      if (item.signal.aborted) item.reject(new DOMException("Aborted", "AbortError"))
    }
    if (!liveItems.length) return
    const signal = liveItems[0].signal
    void this.executeBatch(liveItems, signal)
  }

  private async executeBatch(items: PendingBatchItem[], signal: AbortSignal): Promise<void> {
    const texts = items.map((item) => item.text)
    const requestKey = await sha256("batch", ...items.map((item) => item.cacheKey))
    try {
      const raw = await this.queue.enqueue(
        requestKey,
        async (queueSignal) => {
          const results = await this.provider.translate({
            texts,
            sourceLanguage: this.effectiveSourceLanguage(),
            targetLanguage: this.config.language.targetCode,
            textFormat: items[0].format,
            isBatch: true,
            customPromptsConfig: this.config.translate.customPromptsConfig,
            context: items[0].context,
            signal: queueSignal,
          })
          if (results.length === 1 && texts.length > 1) return parseBatchResult(results[0])
          return results
        },
        signal,
      )
      if (raw.length !== items.length) throw new Error("批量翻译返回数量不匹配")
      await Promise.all(
        items.map(async (item, index) => {
          const normalized = this.normalizeResult(item.text, raw[index] ?? "")
          await this.cache.set(item.cacheKey, normalized)
          item.resolve(normalized)
        }),
      )
    } catch (error) {
      if (!signal.aborted && items.length > 1 && error instanceof Error && error.message.includes("数量")) {
        await Promise.allSettled(
          items.map(async (item) => {
            try {
              item.resolve(await this.executeIndividual(
                item.cacheKey,
                item.text,
                item.format,
                item.signal,
                item.context,
              ))
            } catch (individualError) {
              item.reject(individualError)
            }
          }),
        )
        return
      }
      for (const item of items) item.reject(error)
    }
  }

  private async executeIndividual(
    cacheKey: string,
    text: string,
    format: TranslationTextFormat,
    signal: AbortSignal,
    context?: WebPagePromptContext,
  ): Promise<string> {
    const result = await this.queue.enqueue(
      cacheKey,
      async (queueSignal) => {
        const [translation] = await this.provider.translate({
          texts: [text],
          sourceLanguage: this.effectiveSourceLanguage(),
          targetLanguage: this.config.language.targetCode,
          textFormat: format,
          isBatch: false,
          customPromptsConfig: this.config.translate.customPromptsConfig,
          context,
          signal: queueSignal,
        })
        if (translation === undefined) throw new Error("翻译 API 未返回结果")
        return translation
      },
      signal,
    )
    const normalized = this.normalizeResult(text, result)
    await this.cache.set(cacheKey, normalized)
    return normalized
  }

  private normalizeResult(source: string, result: string): string {
    const trimmed = result.trim()
    if (isNoTranslationSentinel(trimmed)) return ""
    return normalizeForComparison(source) === normalizeForComparison(trimmed) ? "" : trimmed
  }

}
