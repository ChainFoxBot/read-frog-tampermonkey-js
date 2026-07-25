import { ensurePresetStyles } from "@/utils/host/translate/ui/style-injector"

describe("translation preset styles", () => {
  beforeEach(() => {
    document.head.innerHTML = ""
  })

  it("applies the dashed underline preset to translated descendants", () => {
    ensurePresetStyles(document)
    const css = document.querySelector<HTMLStyleElement>(
      "#read-frog-userscript-translation-styles",
    )?.textContent

    expect(css).toContain('[data-read-frog-custom-translation-style="dashedLine"] *')
    expect(css).toContain("text-decoration-style: dashed !important")
    expect(css).toContain("text-decoration-color: var(--read-frog-brand) !important")
  })
})
