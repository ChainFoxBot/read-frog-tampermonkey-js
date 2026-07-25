import type { SiteRule } from "@/site-rules/types"
import { resolveSiteRule } from "@/site-rules/resolve"

function rule(value: Partial<SiteRule> & Pick<SiteRule, "id">): SiteRule {
  return { matches: "example.com", ...value }
}

describe("built-in site-rule resolution", () => {
  it("merges selector base/add/remove fields in rule order", () => {
    const resolved = resolveSiteRule("https://example.com/", [
      rule({ id: "base", excludeSelectors: ["nav", ".ads"] }),
      rule({
        id: "patch",
        "excludeSelectors.add": ["footer", ".promo"],
        "excludeSelectors.remove": [".ads"],
      }),
    ])

    expect(resolved.matchedRuleIds).toEqual(["base", "patch"])
    expect(resolved.excludeSelector).toBe("nav,footer,.promo")
  })

  it("drops malformed and blank selectors without dropping the rule", () => {
    const resolved = resolveSiteRule("https://example.com/", [
      rule({ id: "mixed", includeSelectors: ["article", "bad[", "  ", ".content"] }),
    ])
    expect(resolved.includeSelector).toBe("article,.content")
  })

  it("uses last scalar values and concatenates injected CSS", () => {
    const resolved = resolveSiteRule("https://example.com/", [
      rule({ id: "first", minCharacters: 10, minWords: 2, injectedCss: ".a{}" }),
      rule({ id: "last", minCharacters: 20, injectedCss: ".b{}", "injectedCss.add": [".c{}"] }),
    ])
    expect(resolved.minCharacters).toBe(20)
    expect(resolved.minWords).toBe(2)
    expect(resolved.injectedCss).toBe(".a{}\n.b{}\n.c{}")
  })

  it("ignores built-ins explicitly marked disabled in the bundled dataset", () => {
    const resolved = resolveSiteRule("https://example.com/", [
      rule({ id: "off", enabled: false, excludeSelectors: ["nav"] }),
    ])
    expect(resolved.matchedRuleIds).toEqual([])
    expect(resolved.excludeSelector).toBeNull()
  })
})
