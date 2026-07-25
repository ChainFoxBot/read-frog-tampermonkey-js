const INVISIBLE_TRANSLATION_CHARACTERS = /[\u200B-\u200D\uFEFF]/g
const WHITESPACE_RUN = /\s+/g
const SMART_SINGLE_QUOTES = /[\u2018\u2019\u201A\u201B]/g
const SMART_DOUBLE_QUOTES = /[\u201C\u201D\u201E\u201F]/g

export function prepareTranslationText(value: string | null | undefined): string {
  return value?.replace(INVISIBLE_TRANSLATION_CHARACTERS, "").trim() ?? ""
}

export function normalizeForComparison(value: string | null | undefined): string {
  return prepareTranslationText(value)
    .normalize("NFKC")
    .replace(SMART_SINGLE_QUOTES, "'")
    .replace(SMART_DOUBLE_QUOTES, '"')
    .replace(WHITESPACE_RUN, " ")
    .toLowerCase()
    .trim()
}
