import {
  DEFAULT_TRANSLATE_SYSTEM_PROMPT,
  NO_TRANSLATION_SENTINEL,
  buildEffectivePrompt,
} from "@/providers/prompts"

describe("webpage translation prompts", () => {
  it("uses the upstream default prompt and replaces all webpage tokens", () => {
    const result = buildEffectivePrompt(
      { promptId: null, patterns: [] },
      "Japanese",
      "Hello",
      {
        isBatch: false,
        textFormat: "plain",
        context: {
          webTitle: "Article title",
          webDescription: "Article description",
          webContent: "Article content",
          webSummary: "Article summary",
        },
      },
    )

    expect(DEFAULT_TRANSLATE_SYSTEM_PROMPT).toContain("professional {{targetLanguage}} native translator")
    expect(result.systemPrompt).toContain("professional Japanese native translator")
    expect(result.systemPrompt).toContain("Webpage title: Article title")
    expect(result.systemPrompt).toContain("Webpage summary: Article summary")
    expect(result.prompt).toContain("Hello")
    expect(`${result.systemPrompt}${result.prompt}`).not.toContain("{{targetLanguage}}")
  })

  it("uses a selected custom system/user prompt with context tokens", () => {
    const result = buildEffectivePrompt(
      {
        promptId: "custom",
        patterns: [{
          id: "custom",
          name: "Context prompt",
          systemPrompt: "{{webTitle}} | {{webDescription}} | {{webSummary}}",
          prompt: "{{input}} => {{targetLanguage}} with {{webContent}}",
        }],
      },
      "French",
      "Hello",
      {
        isBatch: false,
        textFormat: "plain",
        context: {
          webTitle: "Title",
          webDescription: "Description",
          webContent: "Content",
          webSummary: "Summary",
        },
      },
    )

    expect(result).toEqual({
      systemPrompt: "Title | Description | Summary",
      prompt: "Hello => French with Content",
    })
  })

  it("always appends batch, sentinel, and HTML marker safety rules", () => {
    const result = buildEffectivePrompt(
      {
        promptId: "custom",
        patterns: [{
          id: "custom",
          name: "Minimal",
          systemPrompt: "Translate carefully.",
          prompt: "{{input}}",
        }],
      },
      "Simplified Chinese",
      '<a data-rf-attr="0">First</a>\n\n%%\n\nSecond',
      { isBatch: true, textFormat: "html" },
    )

    expect(result.systemPrompt).toContain("Multi-paragraph Translation Rules")
    expect(result.systemPrompt).toContain(NO_TRANSLATION_SENTINEL)
    expect(result.systemPrompt).toContain("Protected HTML Marker Rules")
    expect(result.systemPrompt.indexOf("Protected HTML Marker Rules")).toBeGreaterThan(
      result.systemPrompt.indexOf("Multi-paragraph Translation Rules"),
    )
  })

  it("does not treat marker names in ordinary text as protected attributes", () => {
    const result = buildEffectivePrompt(
      { promptId: null, patterns: [] },
      "English",
      "<p>The string data-rf-attr= is documented here.</p>",
      { isBatch: false, textFormat: "html" },
    )

    expect(result.systemPrompt).not.toContain("Protected HTML Marker Rules")
  })

  it("uses stable fallback text for missing context", () => {
    const result = buildEffectivePrompt(
      {
        promptId: "custom",
        patterns: [{
          id: "custom",
          name: "Fallbacks",
          systemPrompt: "{{webTitle}} / {{webDescription}} / {{webSummary}}",
          prompt: "{{webContent}} / {{input}}",
        }],
      },
      "English",
      "Hola",
      { isBatch: false, textFormat: "plain" },
    )

    expect(result.systemPrompt).toBe("No title available / No description available / No summary available")
    expect(result.prompt).toBe("No content available / Hola")
  })
})
