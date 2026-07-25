import { DEFAULT_CONFIG } from "@/config/defaults"
import { DocumentTitleTranslator } from "@/runtime/document-title"
import { TranslationService } from "@/translation/service"

function serviceWithTranslator(translate: (text: string) => Promise<string>) {
  const service = new TranslationService(structuredClone(DEFAULT_CONFIG))
  service.translate = vi.fn((text: string) => translate(text))
  return service
}

async function settleMutations(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.resolve()
}

describe("document title translation", () => {
  beforeEach(() => {
    document.head.innerHTML = "<title>Original title</title>"
  })

  it("translates the title and restores the source title on stop", async () => {
    const service = serviceWithTranslator((text) => Promise.resolve(`译文：${text}`))
    const translator = new DocumentTitleTranslator(
      service,
      "session",
      new AbortController().signal,
    )

    translator.start()
    await vi.waitFor(() => expect(document.title).toBe("译文：Original title"))
    translator.stop()

    expect(document.title).toBe("Original title")
  })

  it("translates dynamic host title updates", async () => {
    const service = serviceWithTranslator((text) => Promise.resolve(`译文：${text}`))
    const translator = new DocumentTitleTranslator(
      service,
      "session",
      new AbortController().signal,
    )
    translator.start()
    await vi.waitFor(() => expect(document.title).toBe("译文：Original title"))

    document.title = "Updated host title"
    await settleMutations()
    await vi.waitFor(() => expect(document.title).toBe("译文：Updated host title"))
    translator.stop()

    expect(document.title).toBe("Updated host title")
  })

  it("continues after the host replaces the title element", async () => {
    const service = serviceWithTranslator((text) => Promise.resolve(`译文：${text}`))
    const translator = new DocumentTitleTranslator(
      service,
      "session",
      new AbortController().signal,
    )
    translator.start()
    await vi.waitFor(() => expect(document.title).toBe("译文：Original title"))

    const next = document.createElement("title")
    next.textContent = "Replacement title"
    document.head.querySelector("title")?.replaceWith(next)
    await settleMutations()
    await vi.waitFor(() => expect(document.title).toBe("译文：Replacement title"))
    translator.stop()

    expect(document.title).toBe("Replacement title")
  })

  it("does not overwrite a newer host title when stopped during a request", async () => {
    let resolveTranslation: ((value: string) => void) | undefined
    const service = serviceWithTranslator(() => new Promise((resolve) => {
      resolveTranslation = resolve
    }))
    const translator = new DocumentTitleTranslator(
      service,
      "session",
      new AbortController().signal,
    )
    translator.start()
    document.title = "New host title"
    await settleMutations()

    translator.stop()
    resolveTranslation?.("Late translation")
    await Promise.resolve()

    expect(document.title).toBe("New host title")
  })
})
