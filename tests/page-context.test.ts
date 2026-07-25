import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config } from "@/config/types"
import type { ProviderRequest, TranslationProvider } from "@/providers/types"
import { getOrCreateWebPageContext, clearWebPageContextCache } from "@/translation/page-context"
import { TranslationService } from "@/translation/service"

function configuredOpenRouterConfig(): Config {
  const config = structuredClone(DEFAULT_CONFIG)
  const provider = config.providers.find((item) => item.provider === "openrouter")
  if (!provider || provider.provider !== "openrouter") throw new Error("Missing OpenRouter")
  provider.apiKey = "test-key"
  provider.model = "test-model"
  config.selectedProviderId = provider.id
  return config
}

function mockServiceProvider(service: TranslationService, summary: string | null | Error) {
  const translate = vi.fn<(request: ProviderRequest) => Promise<string[]>>(
    () => Promise.resolve(["译文"]),
  )
  const summarize = vi.fn<
    (title: string, content: string, signal?: AbortSignal) => Promise<string | null>
  >(() => summary instanceof Error ? Promise.reject(summary) : Promise.resolve(summary))
  const provider = (service as unknown as { provider: TranslationProvider }).provider
  provider.translate = translate
  provider.summarize = summarize
  return { summarize, translate }
}

describe("webpage prompt context", () => {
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
    clearWebPageContextCache()
    document.head.innerHTML = ""
    document.body.innerHTML = ""
  })

  it("extracts metadata and truncates main content to 2000 characters", () => {
    document.title = "Article title"
    const meta = document.createElement("meta")
    meta.name = "description"
    meta.content = "  Article   description  "
    document.head.append(meta)
    const main = document.createElement("main")
    main.textContent = "x".repeat(2500)
    document.body.append(main)

    const context = getOrCreateWebPageContext()

    expect(context.webTitle).toBe("Article title")
    expect(context.webDescription).toBe("Article description")
    expect(context.webContent).toHaveLength(2000)
  })

  it("generates one summary per provider/title/content and reuses it", async () => {
    const config = configuredOpenRouterConfig()
    config.translate.enableAIContentAware = true
    const context = {
      webTitle: "Title",
      webDescription: "Description",
      webContent: "Article content",
    }
    const service = new TranslationService(config, () => context)
    const provider = mockServiceProvider(service, "Summary")
    const controller = new AbortController()

    await service.translate("First", "plain", "session", controller.signal)
    await service.translate("Second", "plain", "session", controller.signal)

    expect(provider.summarize).toHaveBeenCalledOnce()
    expect(provider.translate).toHaveBeenCalledTimes(2)
    expect(provider.translate.mock.calls[0]?.[0].context).toEqual({
      ...context,
      webSummary: "Summary",
    })
  })

  it("passes metadata/content without generating a summary when disabled", async () => {
    const config = configuredOpenRouterConfig()
    config.translate.enableAIContentAware = false
    const context = { webTitle: "Title", webContent: "Content" }
    const service = new TranslationService(config, () => context)
    const provider = mockServiceProvider(service, "Unused")

    await service.translate("Text", "plain", "session", new AbortController().signal)

    expect(provider.summarize).not.toHaveBeenCalled()
    expect(provider.translate.mock.calls[0]?.[0].context).toEqual(context)
  })

  it("degrades to page context when summary generation fails", async () => {
    const config = configuredOpenRouterConfig()
    config.translate.enableAIContentAware = true
    const context = { webTitle: "Title", webContent: "Content" }
    const service = new TranslationService(config, () => context)
    const provider = mockServiceProvider(service, new Error("summary failed"))

    await service.translate("Text", "plain", "session", new AbortController().signal)

    expect(provider.translate.mock.calls[0]?.[0].context).toEqual(context)
  })

  it("does not hide cancellation while generating a summary", async () => {
    const config = configuredOpenRouterConfig()
    config.translate.enableAIContentAware = true
    const service = new TranslationService(config, () => ({ webTitle: "Title", webContent: "Content" }))
    const provider = mockServiceProvider(service, "Unused")
    const controller = new AbortController()
    controller.abort()

    await expect(service.translate("Text", "plain", "session", controller.signal))
      .rejects.toMatchObject({ name: "TranslationCancelledError" })
    expect(provider.translate).not.toHaveBeenCalled()
  })
})
