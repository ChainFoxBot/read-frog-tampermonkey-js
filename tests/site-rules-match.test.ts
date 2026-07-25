import {
  normalizeUrlPattern,
  urlMatchesPattern,
  urlMatchesRule,
} from "@/site-rules/match"

describe("site-rule URL matching", () => {
  it("normalizes hostname and path shorthands", () => {
    expect(normalizeUrlPattern("github.com")).toBe("*://github.com/*")
    expect(normalizeUrlPattern("*.example.com")).toBe("*://*.example.com/*")
    expect(normalizeUrlPattern("developer.apple.com/documentation/*")).toBe(
      "*://developer.apple.com/documentation/*",
    )
    expect(normalizeUrlPattern("HTTPS://Example.COM/Path")).toBe("https://example.com/Path")
  })

  it("supports apex/subdomain, TLD, mid-host and path wildcards", () => {
    expect(urlMatchesPattern("https://example.com/", "*.example.com")).toBe(true)
    expect(urlMatchesPattern("https://deep.sub.example.com/x", "*.example.com")).toBe(true)
    expect(urlMatchesPattern("https://www.amazon.co.jp/dp/1", "www.amazon.*")).toBe(true)
    expect(urlMatchesPattern("https://javdb007.com/x", "javdb*.com")).toBe(true)
    expect(urlMatchesPattern("https://github.com/a/b/settings", "github.com/*/settings")).toBe(true)
  })

  it("rejects unsupported schemes, ports, invalid URLs and invalid patterns", () => {
    expect(normalizeUrlPattern("example.com:8080")).toBeNull()
    expect(normalizeUrlPattern("file:///etc/hosts")).toBeNull()
    expect(urlMatchesPattern("not a url", "github.com")).toBe(false)
    expect(urlMatchesPattern("https://github.com/", "example.com:8080")).toBe(false)
  })

  it("applies excludeMatches after positive matches", () => {
    const rule = {
      matches: "github.com",
      excludeMatches: ["github.com/settings/*", "github.com/*/*/settings"],
    }
    expect(urlMatchesRule("https://github.com/foo/bar", rule)).toBe(true)
    expect(urlMatchesRule("https://github.com/settings/profile", rule)).toBe(false)
  })
})
