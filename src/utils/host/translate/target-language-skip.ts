import { LOCALE_TO_ISO6393, type LangCodeISO6393 } from "@/translation/language-codes"
import type { Config } from "@/config/types"
import { detectLanguageLocally } from "@/translation/language-detection"
import { prepareTranslationText } from "@/translation/text"

const TARGET_TO_DETECTED: Partial<Record<Config["language"]["targetCode"], LangCodeISO6393>> = {
  ...LOCALE_TO_ISO6393,
  "zh-CN": "cmn",
  "zh-TW": "cmn-Hant",
}

export function shouldSkipByLanguage(text: string, config: Config): Promise<boolean> {
  const prepared = prepareTranslationText(text)
  const shouldDetectTarget = config.translate.page.enableTargetLanguageSkip && prepared.length >= 50
  const shouldDetectAdditional = config.translate.page.skipLanguages.length > 0 && prepared.length >= 10
  if (!shouldDetectTarget && !shouldDetectAdditional) return Promise.resolve(false)

  const detected = detectLanguageLocally(prepared).code
  if (detected === "und") return Promise.resolve(false)
  if (shouldDetectAdditional && config.translate.page.skipLanguages.includes(detected)) return Promise.resolve(true)
  return Promise.resolve(
    shouldDetectTarget && detected === TARGET_TO_DETECTED[config.language.targetCode],
  )
}

export function shouldSkipAsTargetLanguage(text: string, config: Config): Promise<boolean> {
  if (config.translate.page.skipLanguages.length > 0) return shouldSkipByLanguage(text, config)
  if (!config.translate.page.enableTargetLanguageSkip) return Promise.resolve(false)
  const prepared = prepareTranslationText(text)
  if (prepared.length < 50) return Promise.resolve(false)
  return Promise.resolve(
    detectLanguageLocally(prepared).code === TARGET_TO_DETECTED[config.language.targetCode],
  )
}
