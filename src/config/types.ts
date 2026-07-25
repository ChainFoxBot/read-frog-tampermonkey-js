import {
  LANG_CODE_ISO6393_OPTIONS,
  type LangCodeISO6393,
} from "@/translation/language-codes"

export const SUPPORTED_LANGUAGES = [
  "ar",
  "de",
  "en",
  "es",
  "fr",
  "hi",
  "id",
  "it",
  "ja",
  "ko",
  "nl",
  "pl",
  "pt",
  "ru",
  "th",
  "tr",
  "uk",
  "vi",
  "zh-CN",
  "zh-TW",
] as const

export const DETECTED_LANGUAGE_CODES = LANG_CODE_ISO6393_OPTIONS

export const PROVIDER_TYPES = [
  "openai-compatible",
  "openrouter",
  "openai",
  "deepseek",
  "xai",
  "deepl",
] as const

export const AI_SDK_REASONING_VALUES = [
  "provider-default",
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
] as const

export const TRANSLATION_NODE_STYLE_PRESETS = [
  "default",
  "blur",
  "blockquote",
  "weakened",
  "dashedLine",
  "border",
  "textColor",
  "background",
] as const

export const WEB_PAGE_PROMPT_TOKENS = [
  "targetLanguage",
  "input",
  "webTitle",
  "webDescription",
  "webContent",
  "webSummary",
] as const

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]
export type SourceLanguageCode = LanguageCode | "auto"
export type DetectedLanguageCode = LangCodeISO6393
export type LanguageDetectionMode = "basic" | "llm"
export type TranslationMode = "bilingual" | "translationOnly"
export type TranslationTextFormat = "plain" | "html"
export type ProviderType = (typeof PROVIDER_TYPES)[number]
export type AISDKReasoning = (typeof AI_SDK_REASONING_VALUES)[number]
export type TranslationNodeStylePreset = (typeof TRANSLATION_NODE_STYLE_PRESETS)[number]
export type WebPagePromptToken = (typeof WEB_PAGE_PROMPT_TOKENS)[number]
export type ProviderExtraBodyValue =
  | null
  | boolean
  | number
  | string
  | ProviderExtraBodyValue[]
  | { [key: string]: ProviderExtraBodyValue }

export interface TranslationNodeStyleConfig {
  preset: TranslationNodeStylePreset
  textColor: string
  isCustom: boolean
  customCSS: string | null
}

export interface ShortcutConfig {
  enabled: boolean
  code: string
  alt: boolean
  control: boolean
  meta: boolean
  shift: boolean
}

export interface TranslatePromptConfig {
  id: string
  name: string
  systemPrompt: string
  prompt: string
}

export interface CustomPromptsConfig {
  promptId: string | null
  patterns: TranslatePromptConfig[]
}

export interface WebPagePromptContext {
  webTitle?: string | null
  webDescription?: string | null
  webContent?: string | null
  webSummary?: string | null
}

interface ProviderConfigBase {
  id: string
  name: string
  description?: string
  enabled: boolean
  provider: ProviderType
  apiKey: string
}

interface LLMProviderConfigBase extends ProviderConfigBase {
  baseURL: string
  model: string
  isCustomModel: boolean
  temperature?: number
  providerOptions?: Record<string, ProviderExtraBodyValue>
  headers?: Record<string, string>
}

interface ExtraBodyProviderConfig extends LLMProviderConfigBase {
  extraBody: Record<string, ProviderExtraBodyValue>
}

interface ReasoningProviderConfig extends LLMProviderConfigBase {
  reasoning: AISDKReasoning
}

export interface OpenAICompatibleProviderConfig extends ExtraBodyProviderConfig {
  provider: "openai-compatible"
}

export interface OpenRouterProviderConfig extends ExtraBodyProviderConfig {
  provider: "openrouter"
}

export interface OpenAIProviderConfig extends ReasoningProviderConfig {
  provider: "openai"
}

export interface DeepSeekProviderConfig extends ReasoningProviderConfig {
  provider: "deepseek"
}

export interface XAIProviderConfig extends ReasoningProviderConfig {
  provider: "xai"
}

export interface DeepLProviderConfig extends ProviderConfigBase {
  provider: "deepl"
}

export type LLMProviderConfig =
  | OpenAICompatibleProviderConfig
  | OpenRouterProviderConfig
  | OpenAIProviderConfig
  | DeepSeekProviderConfig
  | XAIProviderConfig

export type ProviderConfig = LLMProviderConfig | DeepLProviderConfig

export interface Config {
  schemaVersion: 4
  language: {
    sourceCode: SourceLanguageCode
    targetCode: LanguageCode
  }
  languageDetection: {
    mode: LanguageDetectionMode
    providerId: string | null
  }
  providers: ProviderConfig[]
  selectedProviderId: string
  translate: {
    mode: TranslationMode
    enableAIContentAware: boolean
    customPromptsConfig: CustomPromptsConfig
    page: {
      range: "main" | "all"
      minCharactersPerNode: number
      minWordsPerNode: number
      enableTargetLanguageSkip: boolean
      skipLanguages: DetectedLanguageCode[]
      translateDocumentTitle: boolean
      preload: {
        margin: number
        threshold: number
      }
    }
    requestQueueConfig: {
      rate: number
      capacity: number
    }
    batchQueueConfig: {
      maxCharactersPerBatch: number
      maxItemsPerBatch: number
    }
    translationNodeStyle: TranslationNodeStyleConfig
  }
  shortcut: ShortcutConfig
  modeShortcut: ShortcutConfig
  floatingButton: {
    side: "left" | "right"
    position: number
  }
}

export interface ExportedConfig {
  format: "read-frog-userscript-config"
  version: 4
  exportedAt: string
  config: Config
}
