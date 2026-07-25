import {
  ISO6393_TO_6391,
  LANG_CODE_ISO6393_OPTIONS,
  LANG_CODE_TO_EN_NAME,
  LOCALE_TO_ISO6393,
  type LangCodeISO6391,
  type LangCodeISO6393,
} from "@read-frog/definitions"
import { franc } from "franc"

export const PAGE_LANGUAGE_TEXT_SAMPLE_LIMIT = 3000
export const LLM_LANGUAGE_TEXT_LIMIT = 500
const MIN_TEXT_LENGTH = 10
const MIN_METADATA_VERIFICATION_LENGTH = 80
const SHOW_TEXT = 4
const FILTER_ACCEPT = 1
const FILTER_REJECT = 2

const LANGUAGE_META_KEYS = new Set([
  "content-language",
  "dc.language",
  "dcterms.language",
  "inlanguage",
  "language",
  "og:locale",
])
const SKIPPED_TEXT_PARENT_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "IFRAME", "SVG"])
const TRADITIONAL_CHINESE_REGIONS = new Set(["hk", "mo", "tw"])
const ISO6393_BY_LOWERCASE = new Map(
  LANG_CODE_ISO6393_OPTIONS.map((code) => [code.toLowerCase(), code] as const),
)
const ISO6391_TO_ISO6393 = createISO6391ToISO6393Map()

export type LanguageDetectionSource = "metadata" | "llm" | "franc" | "fallback"

export interface LanguageDetectionResult {
  code: LangCodeISO6393 | "und"
  source: LanguageDetectionSource
}

export interface PageLanguageSample {
  metadataCode: LangCodeISO6393 | null
  text: string
}

function createISO6391ToISO6393Map(): Map<string, LangCodeISO6393> {
  const result = new Map<string, LangCodeISO6393>()
  for (const [iso6393, iso6391] of Object.entries(ISO6393_TO_6391) as Array<
    [LangCodeISO6393, LangCodeISO6391 | undefined]
  >) {
    if (iso6391 && !result.has(iso6391.toLowerCase())) result.set(iso6391.toLowerCase(), iso6393)
  }
  for (const [locale, iso6393] of Object.entries(LOCALE_TO_ISO6393) as Array<
    [LangCodeISO6391, LangCodeISO6393 | undefined]
  >) {
    if (iso6393) result.set(locale.toLowerCase(), iso6393)
  }
  return result
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim()
}

function resolveLanguageToken(token: string): LangCodeISO6393 | null {
  const normalized = token.replace(/_/g, "-").replace(/\..*$/, "").trim()
  if (!normalized) return null
  const lower = normalized.toLowerCase()
  const exact = ISO6393_BY_LOWERCASE.get(lower)
  if (exact) return exact
  const parts = lower.split("-").filter(Boolean)
  if (parts[0] === "zh") {
    if (parts.includes("yue")) return "yue"
    if (parts.includes("hant") || parts.some((part) => TRADITIONAL_CHINESE_REGIONS.has(part))) {
      return "cmn-Hant"
    }
    return "cmn"
  }
  return ISO6391_TO_ISO6393.get(lower) ?? ISO6391_TO_ISO6393.get(parts[0] ?? "") ?? null
}

export function resolveLanguageCodeFromLocale(value: string | null | undefined): LangCodeISO6393 | null {
  if (!value) return null
  for (const token of value.split(/[,;]/)) {
    const code = resolveLanguageToken(token)
    if (code) return code
  }
  return null
}

function collectTextSample(root: Node | null, maxLength: number): string {
  if (!root || maxLength <= 0) return ""
  const doc = root.nodeType === Node.DOCUMENT_NODE ? root as Document : root.ownerDocument
  if (!doc?.createTreeWalker) return normalizeText(root.textContent ?? "").slice(0, maxLength)
  const walker = doc.createTreeWalker(root, SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentNode
      const element = parent?.nodeType === Node.ELEMENT_NODE ? parent as Element : null
      if (!element || SKIPPED_TEXT_PARENT_TAGS.has(element.tagName)) return FILTER_REJECT
      return normalizeText(node.textContent ?? "") ? FILTER_ACCEPT : FILTER_REJECT
    },
  })
  let sample = ""
  let current = walker.nextNode()
  while (current && sample.length < maxLength) {
    const text = normalizeText(current.textContent ?? "")
    if (text) {
      const separator = sample ? " " : ""
      const remaining = maxLength - sample.length - separator.length
      if (remaining <= 0) break
      sample += `${separator}${text.slice(0, remaining)}`
    }
    current = walker.nextNode()
  }
  return sample
}

function metadataCandidates(doc: Document): string[] {
  const candidates: string[] = []
  const htmlLang = doc.documentElement?.getAttribute("lang")
  if (htmlLang) candidates.push(htmlLang)
  for (const meta of doc.querySelectorAll("meta")) {
    const keys = [
      meta.getAttribute("http-equiv"),
      meta.getAttribute("name"),
      meta.getAttribute("property"),
      meta.getAttribute("itemprop"),
    ].map((value) => value?.trim().toLowerCase()).filter((value): value is string => Boolean(value))
    if (!keys.some((key) => LANGUAGE_META_KEYS.has(key))) continue
    const content = meta.getAttribute("content")
    if (content) candidates.push(content)
  }
  return candidates
}

export function getPageLanguageSample(doc: Document = document): PageLanguageSample {
  let metadataCode: LangCodeISO6393 | null = null
  for (const candidate of metadataCandidates(doc)) {
    metadataCode = resolveLanguageCodeFromLocale(candidate)
    if (metadataCode) break
  }
  return {
    metadataCode,
    text: [doc.title, collectTextSample(doc.body, PAGE_LANGUAGE_TEXT_SAMPLE_LIMIT)]
      .filter(Boolean)
      .join("\n\n"),
  }
}

export function detectLanguageLocally(text: string): LanguageDetectionResult {
  const prepared = normalizeText(text)
  if (prepared.length < MIN_TEXT_LENGTH) return { code: "und", source: "fallback" }
  const code = franc(prepared)
  return code !== "und" && ISO6393_BY_LOWERCASE.has(code.toLowerCase())
    ? { code: ISO6393_BY_LOWERCASE.get(code.toLowerCase()) ?? "und", source: "franc" }
    : { code: "und", source: "fallback" }
}

function metadataMatches(metadataCode: LangCodeISO6393, code: LangCodeISO6393 | "und"): boolean {
  return code === metadataCode || (metadataCode === "cmn-Hant" && code === "cmn")
}

export function resolvePageLanguage(
  sample: PageLanguageSample,
  detected: LanguageDetectionResult,
): LanguageDetectionResult {
  if (sample.metadataCode && sample.text.trim().length < MIN_METADATA_VERIFICATION_LENGTH) {
    return { code: sample.metadataCode, source: "metadata" }
  }
  if (sample.metadataCode && (detected.code === "und" || metadataMatches(sample.metadataCode, detected.code))) {
    return { code: sample.metadataCode, source: "metadata" }
  }
  return detected
}

export const LANGUAGE_DETECTION_SYSTEM_PROMPT = `You are a language detection assistant. Identify the language of the user text and return its ISO 639-3 code.

Return ONLY a raw JSON object with this shape:
{"reason":"Brief reason","code":"ISO 639-3 code"}

Use "und" when the language is not in the supported list.

Supported ISO 639-3 language codes:
${Object.entries(LANG_CODE_TO_EN_NAME).map(([code, name]) => `- ${code}: ${name}`).join("\n")}`

export function parseDetectedLanguageCode(rawOutput: string): LangCodeISO6393 | "und" | null {
  const cleaned = rawOutput.trim()
    .replace(/^```[ \t]*\w*[ \t]*\n?/, "")
    .replace(/\s*```$/, "")
    .trim()
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== "object") return null
  const code = (parsed as { code?: unknown }).code
  if (code === "und") return code
  return typeof code === "string" ? (ISO6393_BY_LOWERCASE.get(code.toLowerCase()) ?? null) : null
}
