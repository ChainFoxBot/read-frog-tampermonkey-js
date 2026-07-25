import { DEFAULT_CONFIG } from "@/config/defaults"
import { TRANSLATION_NODE_STYLE_PRESETS } from "@/config/types"
import { validateCustomCSS } from "@/translation/custom-css"
import { decorateTranslationNode } from "@/utils/host/translate/ui/decorate-translation"
import { ensurePresetStyles } from "@/utils/host/translate/ui/style-injector"

const PRESET_STYLE_ID = "read-frog-userscript-translation-styles"
const CUSTOM_STYLE_ID = "read-frog-userscript-custom-translation-styles"

describe("translation output styles", () => {
  beforeEach(() => {
    document.head.innerHTML = ""
    document.body.innerHTML = ""
  })

  it("decorates translated nodes with all eight presets", async () => {
    for (const preset of TRANSLATION_NODE_STYLE_PRESETS) {
      const node = document.createElement("span")
      document.body.append(node)
      await decorateTranslationNode(node, {
        ...DEFAULT_CONFIG.translate.translationNodeStyle,
        preset,
        isCustom: false,
        customCSS: null,
      })
      expect(node.dataset.readFrogCustomTranslationStyle).toBe(preset)
    }
    const css = document.querySelector<HTMLStyleElement>(`#${PRESET_STYLE_ID}`)?.textContent ?? ""
    expect(css).toContain('[data-read-frog-custom-translation-style="blur"]')
    expect(css).toContain('[data-read-frog-custom-translation-style="background"]')
    expect(css).toContain("width: 16px")
    expect(css).toContain("border-top-color: oklch(0.57 0.19 255)")
  })

  it("applies the configured translation color as a validated CSS variable", async () => {
    const node = document.createElement("span")
    document.body.append(node)

    await decorateTranslationNode(node, {
      ...DEFAULT_CONFIG.translate.translationNodeStyle,
      textColor: "#aabbcc",
    })

    expect(node.style.getPropertyValue("--read-frog-translation-color")).toBe("#aabbcc")
  })

  it("injects and updates custom CSS in the owning Document", async () => {
    const node = document.createElement("span")
    document.body.append(node)
    await decorateTranslationNode(node, {
      ...DEFAULT_CONFIG.translate.translationNodeStyle,
      preset: "textColor",
      isCustom: true,
      customCSS: '[data-read-frog-custom-translation-style="custom"] { color: red; }',
    })
    expect(node.dataset.readFrogCustomTranslationStyle).toBe("custom")
    expect(document.querySelector<HTMLStyleElement>(`#${CUSTOM_STYLE_ID}`)?.textContent).toContain("red")

    await decorateTranslationNode(node, {
      ...DEFAULT_CONFIG.translate.translationNodeStyle,
      preset: "border",
      isCustom: false,
      customCSS: '[data-read-frog-custom-translation-style="custom"] { color: red; }',
    })
    expect(node.dataset.readFrogCustomTranslationStyle).toBe("border")
    expect(document.querySelector(`#${CUSTOM_STYLE_ID}`)).toBeNull()
  })

  it("recognizes a Document from another browser realm", () => {
    const appended: Node[] = []
    const foreignDocument = {
      nodeType: Node.DOCUMENT_NODE,
      head: { appendChild: (node: Node) => appended.push(node) },
      querySelector: () => null,
      createElement: (tagName: string) => document.createElement(tagName),
    } as unknown as Document

    ensurePresetStyles(foreignDocument)

    expect(appended).toHaveLength(1)
    expect((appended[0] as HTMLStyleElement).textContent).toContain(".read-frog-translated-block-content")
  })

  it("injects preset and custom CSS into an open Shadow Root", async () => {
    const host = document.createElement("div")
    const shadow = host.attachShadow({ mode: "open" })
    const node = document.createElement("span")
    shadow.append(node)
    document.body.append(host)

    await decorateTranslationNode(node, {
      ...DEFAULT_CONFIG.translate.translationNodeStyle,
      preset: "default",
      isCustom: true,
      customCSS: '[data-read-frog-custom-translation-style="custom"] { color: blue; }',
    })

    expect(shadow.querySelector(`#${PRESET_STYLE_ID}`)).toBeTruthy()
    expect(shadow.querySelector<HTMLStyleElement>(`#${CUSTOM_STYLE_ID}`)?.textContent).toContain("blue")
  })

  it("validates CSS syntax, translation-node scope, and remote resources", () => {
    expect(validateCustomCSS(
      '[data-read-frog-custom-translation-style="custom"] { color: green; }',
    )).toEqual({ valid: true })
    const unscoped = validateCustomCSS(".translation { color: green; }")
    expect(unscoped.valid).toBe(false)
    expect(unscoped.error).toContain("翻译节点")
    const externalUrl = validateCustomCSS(
      '[data-read-frog-custom-translation-style="custom"] { background: url(https://example.com/a.png); }',
    )
    expect(externalUrl.valid).toBe(false)
    expect(externalUrl.error).toContain("外部资源")
    const externalImport = validateCustomCSS('@import "https://example.com/style.css";')
    expect(externalImport.valid).toBe(false)
    expect(externalImport.error).toContain("外部资源")
    expect(validateCustomCSS(".translation,,, { color: red; }")).toMatchObject({ valid: false })
    expect(validateCustomCSS("x".repeat(8193))).toEqual({
      valid: false,
      error: "自定义 CSS 不能超过 8 KB",
    })
  })
})
