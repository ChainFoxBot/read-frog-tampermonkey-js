import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config } from "@/config/types"
import type { ProviderRequest, TranslationProvider } from "@/providers/types"
import { TranslationService } from "@/translation/service"

function configuredConfig(): Config {
  const config = structuredClone(DEFAULT_CONFIG)
  const provider = config.providers.find((item) => item.id === config.selectedProviderId)
  if (provider) provider.apiKey = "test-key"
  config.translate.enableAIContentAware = false
  return config
}

function serviceWithProvider(config = configuredConfig()) {
  const service = new TranslationService(config, () => ({}))
  const provider = (service as unknown as { provider: TranslationProvider }).provider
  const translate = vi.fn<(request: ProviderRequest) => Promise<string[]>>(
    (request) => Promise.resolve(request.texts.map((text) => `译文：${text}`)),
  )
  provider.translate = translate
  return { service, translate }
}

describe("translation service batching", () => {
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
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("aggregates twelve short texts into one provider request", async () => {
    const { service, translate } = serviceWithProvider()
    const signal = new AbortController().signal
    const translations = Array.from({ length: 12 }, (_, index) => (
      service.translate(`Short item ${index}`, "plain", "session", signal)
    ))

    await expect(Promise.all(translations)).resolves.toHaveLength(12)
    expect(translate).toHaveBeenCalledOnce()
    expect(translate.mock.calls[0]?.[0]).toMatchObject({
      isBatch: true,
      texts: Array.from({ length: 12 }, (_, index) => `Short item ${index}`),
    })
  })

  it("flushes before a short-text batch would exceed 1200 characters", async () => {
    const { service, translate } = serviceWithProvider()
    const signal = new AbortController().signal
    const texts = Array.from({ length: 11 }, (_, index) => (
      `${String(index).padStart(3, "0")}${"x".repeat(107)}`
    ))
    const translations = texts.map((text) => service.translate(text, "plain", "session", signal))

    await expect(Promise.all(translations)).resolves.toHaveLength(11)
    expect(translate).toHaveBeenCalledTimes(2)
    expect(translate.mock.calls.map(([request]) => request.texts.length)).toEqual([10, 1])
  })

  it("respects a user batch character limit below the internal short-text threshold", async () => {
    const config = configuredConfig()
    config.translate.batchQueueConfig.maxCharactersPerBatch = 50
    const { service, translate } = serviceWithProvider(config)
    const text = "x".repeat(100)

    await service.translate(text, "plain", "session", new AbortController().signal)

    expect(translate).toHaveBeenCalledOnce()
    expect(translate.mock.calls[0]?.[0]).toMatchObject({
      isBatch: false,
      texts: [text],
    })
  })

  it("sends text longer than 120 characters as an individual request", async () => {
    const { service, translate } = serviceWithProvider()
    const text = "x".repeat(121)

    await expect(service.translate(
      text,
      "plain",
      "session",
      new AbortController().signal,
    )).resolves.toBe(`译文：${text}`)
    expect(translate).toHaveBeenCalledOnce()
    expect(translate.mock.calls[0]?.[0]).toMatchObject({
      isBatch: false,
      texts: [text],
    })
  })
})
