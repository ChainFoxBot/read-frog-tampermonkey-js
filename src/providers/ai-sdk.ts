import { createDeepSeek } from "@ai-sdk/deepseek"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { createXai } from "@ai-sdk/xai"
import { generateText, type LanguageModel } from "ai"
import type { LLMProviderConfig } from "@/config/types"
import { gmFetch } from "@/platform/gm-fetch"
import {
  LANGUAGE_DETECTION_SYSTEM_PROMPT,
  parseDetectedLanguageCode,
} from "@/translation/language-detection"
import { buildEffectivePrompt } from "@/providers/prompts"
import { LANGUAGE_NAMES } from "@/providers/languages"
import {
  getEffectiveProviderHeaders,
  getEffectiveProviderOptions,
  getTopLevelReasoning,
} from "@/providers/options"
import type { ProviderRequest, TranslationProvider } from "@/providers/types"

const THINK_TAG_RE = /<\/think>([\s\S]*)/
const RESERVED_CUSTOM_BODY_KEYS = new Set(["model", "messages", "prompt", "stream", "stream_options"])

function mergeCustomRequestBody(
  extraBody: Record<string, unknown>,
  standardBody: Record<string, unknown>,
): Record<string, unknown> {
  const safeExtraBody = Object.fromEntries(
    Object.entries(extraBody).filter(([key]) => !RESERVED_CUSTOM_BODY_KEYS.has(key)),
  )
  const definedStandardBody = Object.fromEntries(
    Object.entries(standardBody).filter(([, value]) => value !== undefined),
  )
  return { ...safeExtraBody, ...definedStandardBody }
}

export function normalizeProviderBaseURL(baseURL: string): string {
  const normalized = baseURL.trim().replace(/\/+$/, "")
  let url: URL
  try {
    url = new URL(normalized)
  } catch {
    throw new Error("API Base URL 格式无效")
  }
  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]"
  if (url.protocol !== "https:" && !(isLocal && url.protocol === "http:")) {
    throw new Error("API Base URL 必须使用 HTTPS；仅本机 localhost 可使用 HTTP")
  }
  return normalized
}

function createModel(config: LLMProviderConfig, fetch: typeof globalThis.fetch): LanguageModel {
  const apiKey = config.apiKey.trim()
  const baseURL = config.baseURL.trim() ? normalizeProviderBaseURL(config.baseURL) : undefined
  const model = config.model.trim()
  const headers = getEffectiveProviderHeaders(config)
  if (config.provider !== "openai-compatible" && !apiKey) {
    throw new Error(`请先配置 ${config.name} API Key`)
  }
  if (!model) throw new Error(`请先配置 ${config.name} 模型`)

  switch (config.provider) {
    case "openai-compatible":
    case "openrouter":
      if (!baseURL) throw new Error(`请先配置 ${config.name} API Base URL`)
      return createOpenAICompatible({
        name: config.provider === "openrouter" ? "openrouter" : "customProvider",
        ...(apiKey && { apiKey }),
        baseURL,
        fetch,
        supportsStructuredOutputs: true,
        headers,
        transformRequestBody: (body) => mergeCustomRequestBody(config.extraBody, body),
      }).languageModel(model)
    case "openai":
      return createOpenAI({ apiKey, ...(baseURL && { baseURL }), fetch, headers }).languageModel(model)
    case "deepseek":
      return createDeepSeek({ apiKey, ...(baseURL && { baseURL }), fetch, headers }).languageModel(model)
    case "xai":
      return createXai({ apiKey, ...(baseURL && { baseURL }), fetch, headers }).languageModel(model)
  }
}

export class AISDKProvider implements TranslationProvider {
  readonly supportsBatch = true

  constructor(
    private readonly config: LLMProviderConfig,
    private readonly fetch: typeof globalThis.fetch = gmFetch,
  ) {}

  async translate(request: ProviderRequest): Promise<string[]> {
    const input = request.texts.join("\n\n%%\n\n")
    const prompt = buildEffectivePrompt(
      request.customPromptsConfig,
      LANGUAGE_NAMES[request.targetLanguage],
      input,
      {
        isBatch: request.isBatch,
        textFormat: request.textFormat,
        context: request.context,
      },
    )
    const { text } = await generateText({
      model: createModel(this.config, this.fetch),
      instructions: prompt.systemPrompt,
      prompt: prompt.prompt,
      reasoning: getTopLevelReasoning(this.config),
      temperature: this.config.temperature,
      providerOptions: getEffectiveProviderOptions(this.config),
      abortSignal: request.signal,
      maxRetries: 0,
    })
    const [, finalTranslation = text] = text.match(THINK_TAG_RE) ?? []
    return [finalTranslation.trim()]
  }

  async detectLanguage(text: string, signal?: AbortSignal) {
    const { text: result } = await generateText({
      model: createModel(this.config, this.fetch),
      instructions: LANGUAGE_DETECTION_SYSTEM_PROMPT,
      prompt: text,
      reasoning: getTopLevelReasoning(this.config),
      temperature: this.config.temperature,
      providerOptions: getEffectiveProviderOptions(this.config),
      abortSignal: signal,
      maxRetries: 0,
    })
    return parseDetectedLanguageCode(result)
  }

  async summarize(
    title: string,
    content: string,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const prepared = content.replace(/\s+/g, " ").trim()
    if (!prepared) return null
    const { text } = await generateText({
      model: createModel(this.config, this.fetch),
      prompt: `Summarize the following article in 2-3 sentences. Focus on the main topic and key points. Return ONLY the summary, no explanations or formatting.\n\nTitle: ${title}\n\nContent:\n${prepared}`,
      reasoning: getTopLevelReasoning(this.config),
      temperature: this.config.temperature,
      providerOptions: getEffectiveProviderOptions(this.config),
      abortSignal: signal,
      maxRetries: 0,
    })
    return text.trim() || null
  }
}
