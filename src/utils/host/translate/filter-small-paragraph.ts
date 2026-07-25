import type { Config } from "@/config/types"
import { getEffectiveSiteRule } from "@/utils/site-rules/effective"

const PURE_HANDLE = /^@\S+$/u

export function shouldFilterSmallParagraph(text: string, config: Config): Promise<boolean> {
  if (PURE_HANDLE.test(text.trim())) return Promise.resolve(true)

  const siteRule = getEffectiveSiteRule(config, window.location.href)
  const minCharacters = siteRule.minCharacters ?? config.translate.page.minCharactersPerNode
  const minWords = siteRule.minWords ?? config.translate.page.minWordsPerNode
  if (text.length < minCharacters) return Promise.resolve(true)
  if (minWords <= 0) return Promise.resolve(false)

  const segmenter = new Intl.Segmenter(
    config.language.sourceCode === "auto" ? "en" : config.language.sourceCode,
    { granularity: "word" },
  )
  const words = [...segmenter.segment(text)].filter((segment) => segment.isWordLike).length
  return Promise.resolve(words < minWords)
}
