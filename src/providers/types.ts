import type {
  Config,
  CustomPromptsConfig,
  DetectedLanguageCode,
  LanguageCode,
  SourceLanguageCode,
  TranslationTextFormat,
  WebPagePromptContext,
} from "@/config/types"
import { getSelectedProvider } from "@/config/providers"
import type { HttpRequestOptions, HttpResponse } from "@/platform/http"

export interface ProviderRequest {
  texts: string[]
  sourceLanguage: SourceLanguageCode
  targetLanguage: LanguageCode
  textFormat: TranslationTextFormat
  isBatch: boolean
  customPromptsConfig: CustomPromptsConfig
  context?: WebPagePromptContext
  signal?: AbortSignal
}

export interface TranslationProvider {
  readonly supportsBatch: boolean
  translate(request: ProviderRequest): Promise<string[]>
  summarize?(title: string, content: string, signal?: AbortSignal): Promise<string | null>
  detectLanguage?(text: string, signal?: AbortSignal): Promise<DetectedLanguageCode | "und" | null>
}

export type HttpTransport = (options: HttpRequestOptions) => Promise<HttpResponse>

export function providerCacheIdentityForId(config: Config, providerId: string): string {
  const provider = config.providers.find((item) => item.id === providerId && item.enabled)
  if (!provider) return "unconfigured"
  if (provider.provider === "deepl") return `${provider.id}:deepl`
  const contract = {
    id: provider.id,
    provider: provider.provider,
    baseURL: provider.baseURL.trim(),
    model: provider.model.trim(),
    temperature: provider.temperature,
    providerOptions: provider.providerOptions,
    headers: provider.headers,
    reasoning: provider.provider === "openai" || provider.provider === "deepseek" || provider.provider === "xai"
      ? provider.reasoning
      : undefined,
    extraBody: provider.provider === "openai-compatible" || provider.provider === "openrouter"
      ? provider.extraBody
      : undefined,
  }
  return JSON.stringify(contract)
}

export function providerCacheIdentity(config: Config): string {
  const provider = getSelectedProvider(config)
  return provider ? providerCacheIdentityForId(config, provider.id) : "unconfigured"
}

export function providerRuntimeIdentityForId(config: Config, providerId: string): string {
  const provider = config.providers.find((item) => item.id === providerId && item.enabled)
  return provider ? `${providerCacheIdentityForId(config, provider.id)}:key:${provider.apiKey}` : "unconfigured"
}

export function providerRuntimeIdentity(config: Config): string {
  const provider = getSelectedProvider(config)
  return provider ? providerRuntimeIdentityForId(config, provider.id) : "unconfigured"
}
