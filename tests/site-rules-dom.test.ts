import type { Config } from "@/config/types"
import { DEFAULT_CONFIG } from "@/config/defaults"
import { BUILT_IN_SITE_RULES } from "@/site-rules/built-in"
import { walkAndLabelElement } from "@/utils/host/dom/traversal"
import { PARAGRAPH_ATTRIBUTE } from "@/utils/constants/dom-labels"
import { shouldFilterSmallParagraph } from "@/utils/host/translate/filter-small-paragraph"

function freshConfig(): Config {
  return structuredClone(DEFAULT_CONFIG)
}

describe("built-in site rules in DOM traversal", () => {
  afterEach(() => {
    document.body.innerHTML = ""
  })

  it("applies built-in character and word thresholds", async () => {
    const rule = {
      id: "test-threshold-rule",
      matches: "example.com",
      minCharacters: 10,
      minWords: 3,
    }
    BUILT_IN_SITE_RULES.push(rule)
    try {
      const config = freshConfig()
      config.translate.page.minCharactersPerNode = 0
      config.translate.page.minWordsPerNode = 0

      await expect(shouldFilterSmallParagraph("short", config)).resolves.toBe(true)
      await expect(shouldFilterSmallParagraph("one two", config)).resolves.toBe(true)
      await expect(shouldFilterSmallParagraph("one two three", config)).resolves.toBe(false)
    } finally {
      BUILT_IN_SITE_RULES.splice(BUILT_IN_SITE_RULES.indexOf(rule), 1)
    }
  })

  it("applies built-in exclude and include selectors to the walker", () => {
    const rule = {
      id: "test-dom-rule",
      matches: "example.com",
      includeSelectors: ["article"],
      excludeSelectors: [".skip"],
    }
    BUILT_IN_SITE_RULES.push(rule)
    try {
      document.body.innerHTML = `
        <article><p id="included">Included paragraph</p><p id="excluded" class="skip">Excluded paragraph</p></article>
        <p id="outside">Outside paragraph</p>
      `
      walkAndLabelElement(document.body, "site-rule-walk", freshConfig())

      expect(document.querySelector("#included")?.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(true)
      expect(document.querySelector("#excluded")?.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(false)
      expect(document.querySelector("#outside")?.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(false)
    } finally {
      BUILT_IN_SITE_RULES.splice(BUILT_IN_SITE_RULES.indexOf(rule), 1)
    }
  })
})
