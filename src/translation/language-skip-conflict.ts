import { LANG_CODE_TO_ZH_NAME } from "@/translation/language-codes"
import type { Config } from "@/config/types"
import type { LanguageDetectionResult } from "@/translation/language-detection"

export function languageSkipConflictMessage(
  config: Config,
  result: LanguageDetectionResult | null,
): string | null {
  if (!result || result.code === "und" || !config.translate.page.skipLanguages.includes(result.code)) {
    return null
  }
  const language = LANG_CODE_TO_ZH_NAME[result.code] ?? result.code
  return `当前页面为${language}，已配置为额外跳过语言。请移除该语言后再翻译。`
}
