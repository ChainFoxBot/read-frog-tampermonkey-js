import type { Config, ProviderConfig, ShortcutConfig } from "@/config/types"
import { DEFAULT_CUSTOM_PROMPTS_CONFIG } from "@/providers/prompts"

export const DEFAULT_PROVIDERS: ProviderConfig[] = [
  {
    id: "openrouter-default",
    name: "OpenRouter",
    enabled: true,
    provider: "openrouter",
    apiKey: "",
    baseURL: "https://openrouter.ai/api/v1",
    model: "x-ai/grok-4-fast:free",
    isCustomModel: false,
    extraBody: {},
  },
  {
    id: "openai-default",
    name: "OpenAI",
    enabled: true,
    provider: "openai",
    apiKey: "",
    baseURL: "https://api.openai.com/v1",
    model: "gpt-5.4-mini",
    isCustomModel: false,
    reasoning: "none",
  },
  {
    id: "deepseek-default",
    name: "DeepSeek",
    enabled: true,
    provider: "deepseek",
    apiKey: "",
    baseURL: "https://api.deepseek.com",
    model: "deepseek-v4-flash",
    isCustomModel: false,
    reasoning: "none",
  },
  {
    id: "xai-default",
    name: "xAI",
    enabled: true,
    provider: "xai",
    apiKey: "",
    baseURL: "https://api.x.ai/v1",
    model: "grok-4.20-0309-non-reasoning",
    isCustomModel: false,
    reasoning: "none",
  },
  {
    id: "deepl-default",
    name: "DeepL",
    enabled: true,
    provider: "deepl",
    apiKey: "",
  },
]

export const DEFAULT_MODE_SHORTCUT: ShortcutConfig = {
  enabled: true,
  code: "KeyM",
  alt: true,
  control: false,
  meta: false,
  shift: true,
}

export const DEFAULT_CONFIG: Config = {
  schemaVersion: 4,
  language: {
    sourceCode: "auto",
    targetCode: "zh-CN",
  },
  languageDetection: {
    mode: "basic",
    providerId: null,
  },
  providers: structuredClone(DEFAULT_PROVIDERS),
  selectedProviderId: "openrouter-default",
  translate: {
    mode: "bilingual",
    enableAIContentAware: false,
    customPromptsConfig: structuredClone(DEFAULT_CUSTOM_PROMPTS_CONFIG),
    page: {
      range: "all",
      minCharactersPerNode: 0,
      minWordsPerNode: 0,
      enableTargetLanguageSkip: true,
      skipLanguages: [],
      translateDocumentTitle: true,
      preload: {
        margin: 1000,
        threshold: 0,
      },
    },
    requestQueueConfig: {
      rate: 8,
      capacity: 20,
    },
    batchQueueConfig: {
      maxCharactersPerBatch: 1200,
      maxItemsPerBatch: 12,
    },
    translationNodeStyle: {
      preset: "textColor",
      textColor: "#272a36",
      isCustom: false,
      customCSS: null,
    },
  },
  shortcut: {
    enabled: true,
    code: "KeyT",
    alt: true,
    control: false,
    meta: false,
    shift: true,
  },
  modeShortcut: { ...DEFAULT_MODE_SHORTCUT },
  floatingButton: {
    side: "right",
    position: 0.66,
  },
}
