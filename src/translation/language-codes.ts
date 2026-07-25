import { data as francData } from "franc/data.js"
import { expressions as francExpressions } from "franc/expressions.js"
import { iso6393To1 } from "iso-639-3"

export type LangCodeISO6391 = string
export type LangCodeISO6393 = string

const FRANC_LANGUAGE_CODES = new Set([
  ...Object.values(francData).flatMap((languages) => Object.keys(languages)),
  ...Object.keys(francExpressions),
])

export const LANG_CODE_ISO6393_OPTIONS = [...FRANC_LANGUAGE_CODES, "cmn-Hant"].sort()
export const LANG_CODE_ISO6391_OPTIONS = [...new Set(Object.values(iso6393To1))].sort()

export const ISO6393_TO_6391: Readonly<Record<string, string | undefined>> = {
  ...iso6393To1,
  "cmn-Hant": "zh",
}

export const LOCALE_TO_ISO6393: Readonly<Record<string, string | undefined>> = {
  ...Object.fromEntries(
    Object.entries(iso6393To1).map(([iso6393Code, iso6391Code]) => [iso6391Code, iso6393Code]),
  ),
  ar: "arb",
  zh: "cmn",
}

const ENGLISH_DISPLAY_NAMES = new Intl.DisplayNames(["en"], { type: "language" })
const CHINESE_DISPLAY_NAMES = new Intl.DisplayNames(["zh-CN"], { type: "language" })

function displayLanguageName(
  displayNames: Intl.DisplayNames,
  code: string,
): string | undefined {
  try {
    const name = displayNames.of(code)
    return name && name !== code ? name : undefined
  } catch {
    return undefined
  }
}

export const LANG_CODE_TO_EN_NAME: Readonly<Record<string, string>> = Object.fromEntries(
  LANG_CODE_ISO6393_OPTIONS.map((code) => {
    const displayCode = ISO6393_TO_6391[code] ?? code
    return [code, displayLanguageName(ENGLISH_DISPLAY_NAMES, displayCode) ?? code]
  }),
)

const CHINESE_NAMES = Object.fromEntries(
  LANG_CODE_ISO6393_OPTIONS.map((code) => {
    const displayCode = ISO6393_TO_6391[code] ?? code
    return [
      code,
      displayLanguageName(CHINESE_DISPLAY_NAMES, displayCode) ?? LANG_CODE_TO_EN_NAME[code] ?? code,
    ]
  }),
)

export const LANG_CODE_TO_ZH_NAME: Readonly<Record<string, string>> = {
  ...CHINESE_NAMES,
  cmn: "简体中文",
  "cmn-Hant": "繁体中文",
  yue: "粤语",
}
