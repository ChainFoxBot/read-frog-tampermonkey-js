import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config } from "@/config/types"
import { flushBatchedOperations } from "@/utils/host/dom/batch-dom"
import { walkAndLabelElement } from "@/utils/host/dom/traversal"
import {
  removeAllTranslatedWrapperNodes,
  translateNodeTranslationOnlyMode,
  translateNodesBilingualMode,
  translateWalkedElement,
} from "@/utils/host/translate/node-manipulation"
import { CONTENT_WRAPPER_CLASS, TRANSLATION_ONLY_ATTRIBUTE } from "@/utils/constants/dom-labels"
import { translateTextForPage } from "@/utils/host/translate/translate-variants"

vi.mock("@/utils/host/translate/translate-variants", () => ({
  translateTextForPage: vi.fn<(...args: unknown[]) => Promise<string>>().mockResolvedValue("你好"),
}))

async function translatePage(mode: "bilingual" | "translationOnly"): Promise<void> {
  const config = { ...DEFAULT_CONFIG, translate: { ...DEFAULT_CONFIG.translate, mode } }
  const id = "test-walk"
  walkAndLabelElement(document.body, id, config)
  await translateWalkedElement(document.body, id, config, false)
  flushBatchedOperations()
}

describe("high-fidelity DOM translation", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    vi.mocked(translateTextForPage).mockReset().mockResolvedValue("你好")
  })

  afterEach(() => {
    removeAllTranslatedWrapperNodes()
    flushBatchedOperations()
  })

  it("adds bilingual output without replacing source nodes", async () => {
    const source = document.createElement("p")
    const sourceText = document.createTextNode("Hello world")
    source.append(sourceText)
    document.body.append(source)

    await translatePage("bilingual")

    const wrapper = document.querySelector<HTMLElement>(`.${CONTENT_WRAPPER_CLASS}`)
    expect(wrapper?.textContent?.trim()).toBe("你好")
    expect(source.firstChild).toBe(sourceText)
    expect(source.textContent).toContain("Hello world")
    expect(translateTextForPage).toHaveBeenCalledWith("Hello world", "plain")
  })

  it("renders common Markdown in bilingual output", async () => {
    const source = document.createElement("p")
    source.textContent = "Hello world"
    document.body.append(source)
    vi.mocked(translateTextForPage).mockResolvedValue("这是 **重点** 和 `代码`")

    await translatePage("bilingual")

    const wrapper = document.querySelector<HTMLElement>(`.${CONTENT_WRAPPER_CLASS}`)
    expect(wrapper?.querySelector("strong")?.textContent).toBe("重点")
    expect(wrapper?.querySelector("code")?.textContent).toBe("代码")
    expect(wrapper?.textContent).not.toContain("**")
  })

  it("swaps translation-only text and restores the same text node", async () => {
    const source = document.createElement("p")
    const sourceText = document.createTextNode("Hello world")
    source.append(sourceText)
    document.body.append(source)

    await translatePage("translationOnly")

    expect(sourceText.data).toBe("你好")
    expect(source.hasAttribute(TRANSLATION_ONLY_ATTRIBUTE)).toBe(true)
    expect(source.firstChild).toBe(sourceText)

    removeAllTranslatedWrapperNodes()
    expect(sourceText.data).toBe("Hello world")
    expect(source.hasAttribute(TRANSLATION_ONLY_ATTRIBUTE)).toBe(false)
  })

  it("renders Markdown in translation-only mode and restores original nodes", async () => {
    const source = document.createElement("p")
    const sourceText = document.createTextNode("Hello world")
    source.append(sourceText)
    document.body.append(source)
    vi.mocked(translateTextForPage).mockResolvedValue("这是 **重点**")

    await translatePage("translationOnly")

    const wrapper = document.querySelector<HTMLElement>(`.${CONTENT_WRAPPER_CLASS}`)
    expect(wrapper?.querySelector("strong")?.textContent).toBe("重点")
    expect(source.contains(sourceText)).toBe(false)

    removeAllTranslatedWrapperNodes()
    expect(source.firstChild).toBe(sourceText)
    expect(sourceText.data).toBe("Hello world")
  })

  it("restores nested markup after translation-only mode", async () => {
    const source = document.createElement("p")
    const link = document.createElement("a")
    const sourceText = document.createTextNode("Hello")
    link.href = "https://example.com"
    link.append(sourceText)
    source.append(link)
    document.body.append(source)

    await translatePage("translationOnly")
    expect(sourceText.data).toBe("你好")

    removeAllTranslatedWrapperNodes()
    expect(source.firstElementChild).toBe(link)
    expect(link.firstChild).toBe(sourceText)
    expect(sourceText.data).toBe("Hello")
  })

  it("supports direct mode renderers for a labeled paragraph", async () => {
    const config: Config = {
      ...DEFAULT_CONFIG,
      translate: { ...DEFAULT_CONFIG.translate, mode: "bilingual" },
    }
    const source = document.createElement("p")
    source.textContent = "Hello"
    document.body.append(source)
    walkAndLabelElement(source, "direct", config)

    await translateNodesBilingualMode([source], "direct", config)
    flushBatchedOperations()
    expect(source.querySelector(`.${CONTENT_WRAPPER_CLASS}`)).toBeTruthy()

    removeAllTranslatedWrapperNodes()
    config.translate.mode = "translationOnly"
    walkAndLabelElement(source, "direct-only", config)
    await translateNodeTranslationOnlyMode([source], "direct-only", config)
    flushBatchedOperations()
    expect(source.textContent).toBe("你好")
  })
})
