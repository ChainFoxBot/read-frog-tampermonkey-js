import { DEFAULT_CONFIG } from "@/config/defaults"
import { BUILT_IN_SITE_RULES } from "@/site-rules/built-in"
import { getEffectiveSiteRule } from "@/utils/site-rules/effective"

describe("bundled site rules", () => {
  it("ships the complete upstream dataset including YouTube webpage rules", () => {
    expect(BUILT_IN_SITE_RULES).toHaveLength(479)
    const ids = new Set(BUILT_IN_SITE_RULES.map((rule) => rule.id))
    expect(ids).toContain("youtube")
    expect(ids).toContain("readfrog-youtube")
    expect(ids).toContain("readfrog-github")
  })

  it("resolves representative GitHub and YouTube rules", () => {
    const github = getEffectiveSiteRule(DEFAULT_CONFIG, "https://github.com/foo/bar")
    expect(github.matchedRuleIds).toContain("readfrog-github")
    expect(github.excludeSelector).toContain("table.diff-table")
    expect(github.forceBlockNodeSelector).toContain("task-lists")

    const youtube = getEffectiveSiteRule(DEFAULT_CONFIG, "https://www.youtube.com/watch?v=1")
    expect(youtube.matchedRuleIds).toContain("youtube")
    expect(youtube.matchedRuleIds).toContain("readfrog-youtube")
  })

  it("memoizes by config object identity and URL", () => {
    const first = getEffectiveSiteRule(DEFAULT_CONFIG, "https://github.com/foo")
    const second = getEffectiveSiteRule(DEFAULT_CONFIG, "https://github.com/foo")
    expect(second).toBe(first)
  })
})
