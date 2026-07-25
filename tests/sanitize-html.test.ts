import { sanitizeTranslatedHTML } from "@/utils/host/translate/dom/sanitize-translated-html"

describe("translated HTML sanitizer", () => {
  it("removes scripts, event handlers, unsafe URLs, and unknown tags", () => {
    const fragment = sanitizeTranslatedHTML(
      document,
      '<p onclick="alert(1)"><script>alert(2)</script><strong>安全</strong><a href="javascript:alert(3)">链接</a><blink>保留文本</blink></p>',
    )
    expect(fragment.querySelector("script")).toBeNull()
    expect(fragment.querySelector("[onclick]")).toBeNull()
    expect(fragment.querySelector("a")?.getAttribute("href")).toBeNull()
    expect(fragment.textContent).toContain("安全")
    expect(fragment.textContent).toContain("保留文本")
  })
})
