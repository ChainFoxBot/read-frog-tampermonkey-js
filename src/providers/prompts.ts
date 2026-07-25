import type { CustomPromptsConfig, TranslatePromptConfig } from "@/config/types"
import { parseHtmlAttributeMarkers } from "@/utils/host/translate/html-attribute-markers"

export const BATCH_SEPARATOR = "%%"
export const BATCH_SEPARATOR_LINE_PATTERN = /\r?\n[ \t]*%%[ \t]*\r?\n/
export const NO_TRANSLATION_SENTINEL = "{{NO_TRANSLATION_NEEDED}}"
export const HTML_ATTRIBUTE_MARKER = "data-rf-attr"

export const PROMPT_TOKENS = [
  "targetLanguage",
  "input",
  "webTitle",
  "webDescription",
  "webContent",
  "webSummary",
] as const

const token = (name: string): string => `{{${name}}}`

export const DEFAULT_TRANSLATE_SYSTEM_PROMPT = `You are a professional ${token("targetLanguage")} native translator who needs to fluently translate text into ${token("targetLanguage")}.

## Translation Rules
1. Output only the translated content, without explanations or additional content (such as "Here's the translation:" or "Translation as follows:")
2. The returned translation must maintain exactly the same number of paragraphs and format as the original text.
3. If the text contains HTML tags, consider where the tags should be placed in the translation while maintaining fluency.
4. For content that should not be translated (such as proper nouns, code, etc.), keep the original text.

## Document Metadata for Context Awareness
Webpage title: ${token("webTitle")}
Webpage summary: ${token("webSummary")}`

export const DEFAULT_TRANSLATE_PROMPT = `Translate to ${token("targetLanguage")}:


${token("input")}`

export const DEFAULT_CUSTOM_PROMPTS_CONFIG: CustomPromptsConfig = {
  promptId: null,
  patterns: [],
}

export function parseBatchResult(result: string): string[] {
  return result
    .trim()
    .split(BATCH_SEPARATOR_LINE_PATTERN)
    .map((text) => text.trim())
}

export function isNoTranslationSentinel(text: string): boolean {
  return text.trim() === NO_TRANSLATION_SENTINEL
}

export function createPromptWithTokens(
  systemPrompt: string,
  prompt: string,
  targetLanguage: string,
  input: string,
  context?: {
    webTitle?: string | null
    webDescription?: string | null
    webContent?: string | null
    webSummary?: string | null
  },
): { systemPrompt: string; prompt: string } {
  const replacements: Record<string, string> = {
    targetLanguage,
    input,
    webTitle: context?.webTitle?.trim() || "No title available",
    webDescription: context?.webDescription?.trim() || "No description available",
    webContent: context?.webContent?.trim() || "No content available",
    webSummary: context?.webSummary?.trim() || "No summary available",
  }
  const replace = (value: string) =>
    PROMPT_TOKENS.reduce(
      (result, name) => result.replaceAll(token(name), replacements[name] ?? ""),
      value,
    )
  return { systemPrompt: replace(systemPrompt), prompt: replace(prompt) }
}

const BATCH_RULES = `## Multi-paragraph Translation Rules
1. If input contains a standalone line containing only ${BATCH_SEPARATOR}, use a standalone ${BATCH_SEPARATOR} line in your output. If input has no standalone ${BATCH_SEPARATOR} line, don't use ${BATCH_SEPARATOR} in your output.
2. **CRITICAL**: Treat ${BATCH_SEPARATOR} as a separator only when it appears on its own line. Do not treat ${BATCH_SEPARATOR} as a separator when it appears inside normal text, code, quotes, or punctuation.

## OUTPUT FORMAT:
- **Single paragraph input** → Output translation directly (no separators, no extra text)
- **Multi-paragraph input (input uses standalone ${BATCH_SEPARATOR} separator lines)** → Put ${BATCH_SEPARATOR} on its own line between translations

## Examples

### Multi-paragraph Input:
Paragraph A

${BATCH_SEPARATOR}

Paragraph B (this one is already written in ${token("targetLanguage")})

${BATCH_SEPARATOR}

Paragraph C

### Multi-paragraph Output:
Translation A

${BATCH_SEPARATOR}

${NO_TRANSLATION_SENTINEL}

${BATCH_SEPARATOR}

Translation C

### Single paragraph Input:
Single paragraph content

### Single paragraph Output:
Direct translation without separators`

const SENTINEL_RULES = `## Already-translated Input Rule
If a paragraph of the input is already entirely written in ${token("targetLanguage")} and needs no translation, output the exact marker ${NO_TRANSLATION_SENTINEL} as that paragraph's entire translation instead of repeating the paragraph. Never mix the marker with translated text. If only part of a paragraph is in ${token("targetLanguage")}, translate the whole paragraph normally.`

const MARKER_RULES = `## Protected HTML Marker Rules
These mandatory rules override any conflicting instructions above:
1. Within each input segment (segments are separated by a standalone ${BATCH_SEPARATOR} line when present), preserve every \`${HTML_ATTRIBUTE_MARKER}\` attribute occurrence and its value exactly once in that segment's output.
2. Never add, remove, change, duplicate, rename, renumber, or move a marker to another segment.
3. Keep each marker on its original HTML element.
4. The HTML element carrying a marker may move within its segment to follow the target-language word order.`

export function buildEffectivePrompt(
  config: CustomPromptsConfig,
  targetLanguage: string,
  input: string,
  options: {
    isBatch: boolean
    textFormat: "plain" | "html"
    context?: {
      webTitle?: string | null
      webDescription?: string | null
      webContent?: string | null
      webSummary?: string | null
    }
  },
): { systemPrompt: string; prompt: string } {
  const selected = config.promptId
    ? config.patterns.find((pattern) => pattern.id === config.promptId)
    : undefined
  const prompt: TranslatePromptConfig = selected ?? {
    id: "__default__",
    name: "Default",
    systemPrompt: DEFAULT_TRANSLATE_SYSTEM_PROMPT,
    prompt: DEFAULT_TRANSLATE_PROMPT,
  }
  let systemPrompt = prompt.systemPrompt
  if (options.isBatch) systemPrompt += `\n\n${BATCH_RULES}\n\n${SENTINEL_RULES}`
  if (options.textFormat === "html" && parseHtmlAttributeMarkers(input).length > 0) {
    systemPrompt += `\n\n${MARKER_RULES}`
  }
  return createPromptWithTokens(systemPrompt, prompt.prompt, targetLanguage, input, options.context)
}
