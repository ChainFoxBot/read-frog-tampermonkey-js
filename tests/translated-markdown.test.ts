import {
  containsCommonMarkdown,
  renderTranslatedMarkdown,
  sanitizeTranslatedHTMLWithMarkdown,
} from "@/utils/host/translate/dom/translated-markdown"

describe("translated Markdown", () => {
  it("renders common inline Markdown through the HTML sanitizer", () => {
    const fragment = renderTranslatedMarkdown(
      document,
      "**aaa**、*bbb*、~~ccc~~、`ddd`、[链接](https://example.com)",
    )

    expect(fragment.querySelector("strong")?.textContent).toBe("aaa")
    expect(fragment.querySelector("em")?.textContent).toBe("bbb")
    expect(fragment.querySelector("del")?.textContent).toBe("ccc")
    expect(fragment.querySelector("code")?.textContent).toBe("ddd")
    expect(fragment.querySelector("a")?.getAttribute("href")).toBe("https://example.com")
  })

  it("renders lists, quotes, and line breaks", () => {
    const fragment = renderTranslatedMarkdown(
      document,
      "> 引用\n\n- 第一项\n- 第二项\n\n第一行\n第二行",
    )

    expect(fragment.querySelector("blockquote")?.textContent).toContain("引用")
    expect(fragment.querySelectorAll("li")).toHaveLength(2)
    expect(fragment.querySelector("br")).toBeTruthy()
  })

  it("removes unsafe Markdown links, raw HTML, and event handlers", () => {
    const unsafe = renderTranslatedMarkdown(
      document,
      '[危险](javascript:alert(1))<img src="x" onerror="alert(2)"><script>alert(3)</script>',
    )
    expect(unsafe.querySelector("a")?.getAttribute("href")).toBeNull()
    expect(unsafe.querySelector("img")).toBeNull()
    expect(unsafe.querySelector("script")).toBeNull()
    expect(unsafe.querySelector("[onerror]")).toBeNull()

    const html = sanitizeTranslatedHTMLWithMarkdown(document, "<span>这是 **重点**</span>")
    expect(html.querySelector("span strong")?.textContent).toBe("重点")
  })

  it("detects formatting without treating ordinary punctuation as Markdown", () => {
    expect(containsCommonMarkdown("译文 **aaa**")).toBe(true)
    expect(containsCommonMarkdown("普通译文 * 没有闭合标记")).toBe(false)
  })
})
