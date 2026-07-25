import type { Config } from "@/config/types"
import type { ResolvedSiteRule } from "@/site-rules/resolve"
import { BUILT_IN_SITE_RULES } from "@/site-rules/built-in"
import { resolveSiteRule } from "@/site-rules/resolve"

const cache = new WeakMap<Config, { url: string; rule: ResolvedSiteRule }>()

export type EffectiveSiteRule = ResolvedSiteRule

export function getEffectiveSiteRule(config: Config, url: string): ResolvedSiteRule {
  const cached = cache.get(config)
  if (cached?.url === url) return cached.rule

  const rule = resolveSiteRule(url, BUILT_IN_SITE_RULES)
  cache.set(config, { url, rule })
  return rule
}
