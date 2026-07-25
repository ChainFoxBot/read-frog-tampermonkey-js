import type { Config } from "@/config/types"

const RTL_LANGUAGES = new Set(["ar"])

export function setTranslationDirAndLang(element: HTMLElement, config: Config): void {
  const language = config.language.targetCode
  element.setAttribute("dir", RTL_LANGUAGES.has(language) ? "rtl" : "ltr")
  element.setAttribute("lang", language)
}
