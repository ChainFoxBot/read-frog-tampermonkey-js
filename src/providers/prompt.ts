import type { LanguageCode, TranslationTextFormat } from "@/config/types"
import { LANGUAGE_NAMES } from "@/providers/languages"

export const BATCH_SEPARATOR = "%%"
export const BATCH_SEPARATOR_LINE_PATTERN = /\r?\n[ \t]*%%[ \t]*\r?\n/
export const NO_TRANSLATION_SENTINEL = "{{NO_TRANSLATION_NEEDED}}"

export function parseBatchResult(result: string): string[] {
  return result
    .trim()
    .split(BATCH_SEPARATOR_LINE_PATTERN)
    .map((text) => text.trim())
}

export function isNoTranslationSentinel(text: string): boolean {
  return text.trim() === NO_TRANSLATION_SENTINEL
}

export function createTranslatePrompt(
  texts: string[],
  targetLanguage: LanguageCode,
  textFormat: TranslationTextFormat,
): { system: string; user: string } {
  const target = LANGUAGE_NAMES[targetLanguage]
  const isBatch = texts.length > 1
  const formatRules =
    textFormat === "html"
      ? "Preserve all HTML elements, attributes, placeholder attributes, and their values exactly. Move tags only when required by target-language word order."
      : "Preserve paragraph boundaries and meaningful line breaks."
  const batchRules = isBatch
    ? `\nEach input segment is separated by a standalone ${BATCH_SEPARATOR} line. Return exactly one translated segment per input segment, with the same standalone separator between outputs. Never add a separator inside normal text.`
    : ""

  return {
    system: `You are a professional ${target} native translator. Translate supplied text into ${target}.\n\nRules:\n1. Output only translated content.\n2. ${formatRules}\n3. Keep proper nouns, code, URLs, and content that should not be translated unchanged.\n4. If an entire segment is already ${target}, output exactly ${NO_TRANSLATION_SENTINEL} for that segment.${batchRules}`,
    user: texts.join(`\n\n${BATCH_SEPARATOR}\n\n`),
  }
}
