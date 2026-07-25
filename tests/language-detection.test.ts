import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config, DetectedLanguageCode } from "@/config/types"
import type { TranslationProvider } from "@/providers/types"
import {
  detectLanguageLocally,
  getPageLanguageSample,
  parseDetectedLanguageCode,
  resolveLanguageCodeFromLocale,
  resolvePageLanguage,
} from "@/translation/language-detection"
import { TranslationService } from "@/translation/service"
import { shouldSkipByLanguage } from "@/utils/host/translate/target-language-skip"

function detectionConfig(): Config {
  const config = structuredClone(DEFAULT_CONFIG)
  const provider = config.providers.find((item) => item.provider === "openrouter")
  if (!provider || provider.provider !== "openrouter") throw new Error("Missing OpenRouter")
  provider.apiKey = "test-key"
  config.languageDetection = { mode: "llm", providerId: provider.id }
  return config
}

function mockDetectionProvider(
  service: TranslationService,
  results: Array<DetectedLanguageCode | "und" | null | Error>,
) {
  let index = 0
  const detectLanguage = vi.fn<
    (text: string, signal?: AbortSignal) => Promise<DetectedLanguageCode | "und" | null>
  >((text, signal) => {
    void text
    void signal
    const result = results[Math.min(index++, results.length - 1)]
    return result instanceof Error ? Promise.reject(result) : Promise.resolve(result ?? null)
  })
  ;(service as unknown as { detectionProvider: TranslationProvider }).detectionProvider = {
    supportsBatch: false,
    translate: vi.fn(() => Promise.resolve([])),
    detectLanguage,
  }
  return detectLanguage
}

describe("language detection", () => {
  beforeEach(() => {
    const storage = new Map<string, unknown>()
    vi.stubGlobal("GM", {
      getValue: vi.fn((key: string, fallback: unknown) => Promise.resolve(storage.get(key) ?? fallback)),
      setValue: vi.fn((key: string, value: unknown) => {
        storage.set(key, value)
        return Promise.resolve()
      }),
      deleteValue: vi.fn((key: string) => {
        storage.delete(key)
        return Promise.resolve()
      }),
    })
    document.documentElement.removeAttribute("lang")
    document.head.innerHTML = ""
    document.body.innerHTML = ""
    document.title = ""
  })

  it("resolves ISO 639 locales and Chinese variants", () => {
    expect(resolveLanguageCodeFromLocale("en-US")).toBe("eng")
    expect(resolveLanguageCodeFromLocale("zh-Hant-TW")).toBe("cmn-Hant")
    expect(resolveLanguageCodeFromLocale("zh-yue-HK")).toBe("yue")
    expect(resolveLanguageCodeFromLocale("fra")).toBe("fra")
  })

  it("samples page text while excluding scripts and preserves compatible metadata", () => {
    document.documentElement.lang = "fr-FR"
    document.title = "Bonjour le monde"
    document.body.innerHTML = `
      <main>${"Ceci est un article en français avec suffisamment de texte pour vérifier la langue. ".repeat(6)}</main>
      <script>${"English script noise ".repeat(100)}</script>
    `
    const sample = getPageLanguageSample()
    expect(sample.metadataCode).toBe("fra")
    expect(sample.text).not.toContain("script noise")
    expect(resolvePageLanguage(sample, detectLanguageLocally(sample.text))).toEqual({
      code: "fra",
      source: "metadata",
    })
  })

  it("detects common languages locally and falls back for short text", () => {
    expect(detectLanguageLocally("This is a sufficiently long English sentence for reliable detection.")).toEqual({
      code: "eng",
      source: "franc",
    })
    expect(detectLanguageLocally("Hi")).toEqual({ code: "und", source: "fallback" })
  })

  it("parses fenced LLM JSON and rejects unsupported codes", () => {
    expect(parseDetectedLanguageCode('```json\n{"reason":"Japanese","code":"jpn"}\n```')).toBe("jpn")
    expect(parseDetectedLanguageCode('{"code":"und"}')).toBe("und")
    expect(parseDetectedLanguageCode('{"code":"zzz"}')).toBeNull()
    expect(parseDetectedLanguageCode("not json")).toBeNull()
  })

  it("uses a separately selected LLM Provider with three bounded attempts", async () => {
    document.body.textContent = "x".repeat(1000)
    const service = new TranslationService(detectionConfig())
    const detectLanguage = mockDetectionProvider(service, [null, new Error("retry"), "jpn"])

    await expect(service.detectPageLanguage()).resolves.toEqual({ code: "jpn", source: "llm" })
    expect(detectLanguage).toHaveBeenCalledTimes(3)
    expect(detectLanguage.mock.calls[0]?.[0]).toHaveLength(500)
    expect(service.currentDetectedLanguage).toEqual({ code: "jpn", source: "llm" })
  })

  it("notifies multiple detected-language subscribers", async () => {
    document.body.textContent = "This is a sufficiently long English article for language detection."
    const service = new TranslationService(structuredClone(DEFAULT_CONFIG))
    const first = vi.fn()
    const second = vi.fn()
    const unsubscribeFirst = service.onDetectedLanguageChange(first)
    service.onDetectedLanguageChange(second)

    await service.detectPageLanguage()

    expect(first).toHaveBeenLastCalledWith({ code: "eng", source: "franc" })
    expect(second).toHaveBeenLastCalledWith({ code: "eng", source: "franc" })
    unsubscribeFirst()
    await service.detectPageLanguage()
    expect(first).toHaveBeenCalledTimes(2)
    expect(second).toHaveBeenCalledTimes(3)
  })

  it("resolves auto source language from the current page detection", async () => {
    document.body.textContent = "これは日本語の記事です。言語検出を安定させるために十分な長さがあります。"
    const config = structuredClone(DEFAULT_CONFIG)
    const service = new TranslationService(config)
    const provider = (service as unknown as { provider: TranslationProvider }).provider
    const translate = vi.fn(() => Promise.resolve(["Translated"]))
    provider.translate = translate

    await service.detectPageLanguage()
    await service.translate("Text to translate", "plain", "session", new AbortController().signal)

    expect(translate).toHaveBeenCalledWith(expect.objectContaining({ sourceLanguage: "ja" }))
  })

  it("limits retryable LLM failures to three total attempts", async () => {
    document.body.textContent = "This is a sufficiently long English article for language detection. ".repeat(10)
    const service = new TranslationService(detectionConfig())
    const retryable = Object.assign(new Error("server error"), {
      statusCode: 500,
      responseHeaders: {},
      isRetryable: true,
    })
    const detectLanguage = mockDetectionProvider(service, [retryable])

    await expect(service.detectPageLanguage()).resolves.toEqual({ code: "eng", source: "franc" })
    expect(detectLanguage).toHaveBeenCalledTimes(3)
  })

  it("falls back locally when all LLM attempts fail", async () => {    document.body.textContent = "This is a sufficiently long English article for language detection. ".repeat(10)
    const service = new TranslationService(detectionConfig())
    const detectLanguage = mockDetectionProvider(service, [new Error("failed")])

    await expect(service.detectPageLanguage()).resolves.toEqual({ code: "eng", source: "franc" })
    expect(detectLanguage).toHaveBeenCalledTimes(3)
  })

  it("propagates cancellation instead of falling back", async () => {
    document.body.textContent = "This is a sufficiently long English article for language detection."
    const service = new TranslationService(detectionConfig())
    const controller = new AbortController()
    controller.abort()

    await expect(service.detectPageLanguage(document, controller.signal)).rejects.toMatchObject({
      name: "TranslationCancelledError",
    })
  })

  it("skips configured additional languages locally", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.translate.page.enableTargetLanguageSkip = false
    config.translate.page.skipLanguages = ["jpn"]
    await expect(shouldSkipByLanguage(
      "これは日本語の文章です。言語検出を安定させるために十分な長さがあります。",
      config,
    )).resolves.toBe(true)
    await expect(shouldSkipByLanguage(
      "This is an English sentence and should not match the Japanese skip list.",
      config,
    )).resolves.toBe(false)
  })
})
