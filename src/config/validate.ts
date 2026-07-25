import { DEFAULT_CONFIG, DEFAULT_PROVIDERS } from "@/config/defaults"
import { isProviderConfigured } from "@/config/providers"
import { validateCustomCSS } from "@/translation/custom-css"
import {
  AI_SDK_REASONING_VALUES,
  DETECTED_LANGUAGE_CODES,
  PROVIDER_TYPES,
  SUPPORTED_LANGUAGES,
  TRANSLATION_NODE_STYLE_PRESETS,
  type AISDKReasoning,
  type Config,
  type CustomPromptsConfig,
  type DetectedLanguageCode,
  type ExportedConfig,
  type LanguageCode,
  type ProviderConfig,
  type ProviderExtraBodyValue,
  type ProviderType,
  type ShortcutConfig,
  type SourceLanguageCode,
  type TranslatePromptConfig,
  type TranslationMode,
  type TranslationNodeStyleConfig,
  type TranslationNodeStylePreset,
} from "@/config/types"

const languageCodes = new Set<string>(SUPPORTED_LANGUAGES)
const detectedLanguageCodes = new Set<string>(DETECTED_LANGUAGE_CODES)
const providerTypes = new Set<string>(PROVIDER_TYPES)
const reasoningValues = new Set<string>(AI_SDK_REASONING_VALUES)
const translationModes = new Set<TranslationMode>(["bilingual", "translationOnly"])
const stylePresets = new Set<string>(TRANSLATION_NODE_STYLE_PRESETS)
const forbiddenObjectKeys = new Set(["__proto__", "constructor", "prototype"])
const MAX_PROMPT_PATTERNS = 100
const MAX_PROMPT_FIELD_LENGTH = 65_536
const MAX_CUSTOM_CSS_LENGTH = 8192

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function stringValue(value: unknown, fallback: string, maxLength: number): string {
  return typeof value === "string" && value.length <= maxLength ? value : fallback
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

function numberValue(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback
}

function recordValue(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

function sourceLanguageValue(value: unknown): SourceLanguageCode {
  return value === "auto" || (typeof value === "string" && languageCodes.has(value))
    ? (value as SourceLanguageCode)
    : DEFAULT_CONFIG.language.sourceCode
}

function targetLanguageValue(value: unknown): LanguageCode {
  return typeof value === "string" && languageCodes.has(value)
    ? (value as LanguageCode)
    : DEFAULT_CONFIG.language.targetCode
}

function normalizeExtraBodyValue(value: unknown, depth = 0): ProviderExtraBodyValue | undefined {
  if (depth > 10) return undefined
  if (value === null || typeof value === "boolean" || typeof value === "string") return value
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined
  if (Array.isArray(value)) {
    const normalized: ProviderExtraBodyValue[] = []
    for (const item of value.slice(0, 100)) {
      const next = normalizeExtraBodyValue(item, depth + 1)
      if (next !== undefined) normalized.push(next)
    }
    return normalized
  }
  if (!isRecord(value)) return undefined

  const normalized: Record<string, ProviderExtraBodyValue> = {}
  for (const [key, item] of Object.entries(value).slice(0, 100)) {
    if (!key || key.length > 128 || forbiddenObjectKeys.has(key)) continue
    const next = normalizeExtraBodyValue(item, depth + 1)
    if (next !== undefined) normalized[key] = next
  }
  return normalized
}

function normalizeExtraBody(value: unknown): Record<string, ProviderExtraBodyValue> {
  const normalized = normalizeExtraBodyValue(value)
  if (!isRecord(normalized)) return {}
  return JSON.stringify(normalized).length <= 65_536 ? normalized : {}
}

function optionalNumberValue(value: unknown, min: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= min ? value : undefined
}

function normalizeHeaders(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {}
  const headers: Record<string, string> = {}
  for (const [key, item] of Object.entries(value).slice(0, 100)) {
    if (!key || key.length > 128 || forbiddenObjectKeys.has(key)) continue
    if (typeof item === "string" && item.length <= 4096) headers[key] = item
  }
  return JSON.stringify(headers).length <= 65_536 ? headers : {}
}

function normalizeDetectedLanguages(value: unknown): DetectedLanguageCode[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(
    (item): item is DetectedLanguageCode => typeof item === "string" && detectedLanguageCodes.has(item),
  ))].slice(0, DETECTED_LANGUAGE_CODES.length)
}

function normalizeShortcut(value: unknown, fallback: ShortcutConfig): ShortcutConfig {
  const shortcut = recordValue(value)
  return {
    enabled: booleanValue(shortcut.enabled, fallback.enabled),
    code: stringValue(shortcut.code, fallback.code, 64),
    alt: booleanValue(shortcut.alt, fallback.alt),
    control: booleanValue(shortcut.control, fallback.control),
    meta: booleanValue(shortcut.meta, fallback.meta),
    shift: booleanValue(shortcut.shift, fallback.shift),
  }
}

function normalizeTranslationNodeStyle(value: unknown): TranslationNodeStyleConfig {
  const style = recordValue(value)
  const preset = typeof style.preset === "string" && stylePresets.has(style.preset)
    ? style.preset as TranslationNodeStylePreset
    : DEFAULT_CONFIG.translate.translationNodeStyle.preset
  const customCSS = style.customCSS === null || (
    typeof style.customCSS === "string" &&
    style.customCSS.length <= MAX_CUSTOM_CSS_LENGTH &&
    validateCustomCSS(style.customCSS).valid
  )
    ? style.customCSS
    : DEFAULT_CONFIG.translate.translationNodeStyle.customCSS
  return {
    preset,
    textColor: typeof style.textColor === "string" && /^#[0-9a-fA-F]{6}$/.test(style.textColor)
      ? style.textColor.toLowerCase()
      : DEFAULT_CONFIG.translate.translationNodeStyle.textColor,
    isCustom: booleanValue(style.isCustom, DEFAULT_CONFIG.translate.translationNodeStyle.isCustom),
    customCSS,
  }
}

function defaultProvider(type: ProviderType): ProviderConfig {
  if (type === "openai-compatible") {
    return {
      id: "custom-provider",
      name: "Custom Provider",
      enabled: true,
      provider: type,
      apiKey: "",
      baseURL: "https://api.example.com/v1",
      model: "",
      isCustomModel: true,
      extraBody: {},
    }
  }
  const provider = DEFAULT_PROVIDERS.find((item) => item.provider === type)
  if (!provider) throw new Error(`Unsupported provider type: ${type}`)
  return structuredClone(provider)
}

function normalizePrompt(value: unknown, index: number): TranslatePromptConfig | null {
  if (!isRecord(value)) return null
  const id = stringValue(value.id, `prompt-${index + 1}`, 128).trim()
  const name = stringValue(value.name, `Prompt ${index + 1}`, 256).trim()
  const systemPrompt = stringValue(value.systemPrompt, "", MAX_PROMPT_FIELD_LENGTH)
  const prompt = stringValue(value.prompt, "", MAX_PROMPT_FIELD_LENGTH)
  if (!id || !name || !prompt) return null
  return { id, name, systemPrompt, prompt }
}

function normalizePrompts(value: unknown): CustomPromptsConfig {
  const root = recordValue(value)
  const patterns = Array.isArray(root.patterns)
    ? root.patterns.slice(0, MAX_PROMPT_PATTERNS).map(normalizePrompt).filter((item) => item !== null)
    : []
  const ids = new Set<string>()
  const uniquePatterns = patterns.filter((pattern) => {
    if (ids.has(pattern.id)) return false
    ids.add(pattern.id)
    return true
  })
  const promptId = typeof root.promptId === "string" && ids.has(root.promptId) ? root.promptId : null
  return { promptId, patterns: uniquePatterns }
}

function normalizeProvider(value: unknown, index: number): ProviderConfig | null {
  if (!isRecord(value) || !providerTypes.has(value.provider as string)) return null
  const type = value.provider as ProviderType
  const fallback = defaultProvider(type)
  const id = stringValue(value.id, `${fallback.id}-${index + 1}`, 128).trim() || `${fallback.id}-${index + 1}`
  const description = typeof value.description === "string" && value.description.length <= 2048
    ? value.description
    : fallback.description
  const common = {
    id,
    name: stringValue(value.name, fallback.name, 256).trim() || fallback.name,
    ...(description !== undefined && { description }),
    enabled: booleanValue(value.enabled, true),
    apiKey: stringValue(value.apiKey, "", 4096),
  }

  if (type === "deepl") return { ...common, provider: type }

  const llmFallback = fallback.provider === "deepl" ? null : fallback
  if (!llmFallback) return null
  const temperature = optionalNumberValue(value.temperature, 0)
  const providerOptions = Object.hasOwn(value, "providerOptions")
    ? normalizeExtraBody(value.providerOptions)
    : undefined
  const headers = Object.hasOwn(value, "headers") ? normalizeHeaders(value.headers) : undefined
  const llm = {
    ...common,
    provider: type,
    baseURL: stringValue(value.baseURL, llmFallback.baseURL, 2048),
    model: stringValue(value.model, llmFallback.model, 256),
    isCustomModel: booleanValue(value.isCustomModel, llmFallback.isCustomModel),
    ...(temperature !== undefined && { temperature }),
    ...(providerOptions !== undefined && { providerOptions }),
    ...(headers !== undefined && { headers }),
  }
  if (type === "openai-compatible" || type === "openrouter") {
    return { ...llm, provider: type, extraBody: normalizeExtraBody(value.extraBody) }
  }
  const fallbackReasoning = llmFallback.provider === "openai" ||
    llmFallback.provider === "deepseek" || llmFallback.provider === "xai"
    ? llmFallback.reasoning
    : "none"
  const reasoning = reasoningValues.has(value.reasoning as string)
    ? value.reasoning as AISDKReasoning
    : fallbackReasoning
  return { ...llm, provider: type, reasoning }
}

function normalizeProviders(value: unknown, addMissingOpenRouter: boolean): ProviderConfig[] {
  const input = Array.isArray(value)
    ? value.slice(0, 100).map(normalizeProvider).filter((item) => item !== null)
    : []
  const providers = input.length > 0 ? input : structuredClone(DEFAULT_PROVIDERS)
  if (addMissingOpenRouter && !providers.some((provider) => provider.provider === "openrouter")) {
    providers.unshift(structuredClone(defaultProvider("openrouter")))
  }

  const usedIds = new Set<string>()
  return providers.map((provider, index) => {
    let id = provider.id
    let suffix = 2
    while (usedIds.has(id)) id = `${provider.id}-${suffix++}`
    usedIds.add(id)
    return id === provider.id ? provider : { ...provider, id: id || `provider-${index + 1}` }
  })
}

function migrateLegacyProviders(root: Record<string, unknown>): {
  providers: ProviderConfig[]
  selectedProviderId: string
} | null {
  const legacyProvider = recordValue(root.provider)
  if (!legacyProvider.kind) return null

  const providers = structuredClone(DEFAULT_PROVIDERS)
  const custom: ProviderConfig = {
    id: "custom-default",
    name: "Custom Provider",
    enabled: true,
    provider: "openai-compatible",
    apiKey: "",
    baseURL: "https://api.example.com/v1",
    model: "",
    isCustomModel: true,
    extraBody: {},
  }
  const deepl = providers.find((provider) => provider.provider === "deepl")
  const legacyCustom = recordValue(legacyProvider.openAICompatible)
  const legacyDeepL = recordValue(legacyProvider.deepl)
  if (custom.provider === "openai-compatible") {
    custom.apiKey = stringValue(legacyCustom.apiKey, "", 4096)
    custom.baseURL = stringValue(legacyCustom.baseURL, custom.baseURL, 2048)
    custom.model = stringValue(legacyCustom.model, custom.model, 256)
    if (
      !custom.apiKey &&
      custom.baseURL === "https://api.openai.com/v1" &&
      custom.model === "gpt-4.1-mini"
    ) {
      custom.model = ""
    }
  }
  if (deepl) deepl.apiKey = stringValue(legacyDeepL.apiKey, "", 4096)
  providers.unshift(custom)

  return {
    providers,
    selectedProviderId: legacyProvider.kind === "deepl" ? "deepl-default" : "custom-default",
  }
}

export function normalizeConfig(value: unknown): Config {
  const root = recordValue(value)
  const language = recordValue(root.language)
  const translate = recordValue(root.translate)
  const page = recordValue(translate.page)
  const preload = recordValue(page.preload)
  const requestQueueConfig = recordValue(translate.requestQueueConfig)
  const batchQueueConfig = recordValue(translate.batchQueueConfig)
  const languageDetection = recordValue(root.languageDetection)
  const floatingButton = recordValue(root.floatingButton)

  const legacyProviders = migrateLegacyProviders(root)
  const storedSchemaVersion = typeof root.schemaVersion === "number" ? root.schemaVersion : 0
  const providers = legacyProviders?.providers ?? normalizeProviders(root.providers, storedSchemaVersion < 4)
  const requestedProviderId = stringValue(
    legacyProviders?.selectedProviderId ?? root.selectedProviderId,
    DEFAULT_CONFIG.selectedProviderId,
    128,
  )
  const selectedProviderId = providers.some(
    (provider) => provider.id === requestedProviderId && provider.enabled,
  )
    ? requestedProviderId
    : (providers.find((provider) => provider.enabled)?.id ?? providers[0]?.id ?? "")
  const mode = translationModes.has(translate.mode as TranslationMode)
    ? (translate.mode as TranslationMode)
    : DEFAULT_CONFIG.translate.mode
  const requestedDetectionProviderId = typeof languageDetection.providerId === "string"
    ? languageDetection.providerId
    : null
  const detectionProvider = providers.find((provider) => (
    provider.id === requestedDetectionProviderId &&
    provider.provider !== "deepl" &&
    isProviderConfigured(provider)
  ))
  const detectionMode = languageDetection.mode === "llm" && detectionProvider ? "llm" : "basic"

  return {
    schemaVersion: 4,
    language: {
      sourceCode: sourceLanguageValue(language.sourceCode),
      targetCode: targetLanguageValue(language.targetCode),
    },
    languageDetection: {
      mode: detectionMode,
      providerId: detectionMode === "llm" && detectionProvider ? detectionProvider.id : null,
    },
    providers,
    selectedProviderId,
    translate: {
      mode,
      enableAIContentAware: booleanValue(
        translate.enableAIContentAware,
        DEFAULT_CONFIG.translate.enableAIContentAware,
      ),
      customPromptsConfig: normalizePrompts(translate.customPromptsConfig),
      page: {
        range: page.range === "main" ? "main" : "all",
        minCharactersPerNode: numberValue(
          page.minCharactersPerNode,
          DEFAULT_CONFIG.translate.page.minCharactersPerNode,
          0,
          1000,
        ),
        minWordsPerNode: numberValue(
          page.minWordsPerNode,
          DEFAULT_CONFIG.translate.page.minWordsPerNode,
          0,
          100,
        ),
        enableTargetLanguageSkip: booleanValue(
          page.enableTargetLanguageSkip,
          DEFAULT_CONFIG.translate.page.enableTargetLanguageSkip,
        ),
        skipLanguages: normalizeDetectedLanguages(page.skipLanguages),
        translateDocumentTitle: booleanValue(
          page.translateDocumentTitle,
          DEFAULT_CONFIG.translate.page.translateDocumentTitle,
        ),
        preload: {
          margin: numberValue(preload.margin, DEFAULT_CONFIG.translate.page.preload.margin, 0, 10000),
          threshold: numberValue(preload.threshold, DEFAULT_CONFIG.translate.page.preload.threshold, 0, 1),
        },
      },
      requestQueueConfig: {
        rate: numberValue(requestQueueConfig.rate, DEFAULT_CONFIG.translate.requestQueueConfig.rate, 0.01, 100),
        capacity: numberValue(requestQueueConfig.capacity, DEFAULT_CONFIG.translate.requestQueueConfig.capacity, 1, 20),
      },
      batchQueueConfig: {
        maxCharactersPerBatch: numberValue(
          batchQueueConfig.maxCharactersPerBatch,
          DEFAULT_CONFIG.translate.batchQueueConfig.maxCharactersPerBatch,
          1,
          100000,
        ),
        maxItemsPerBatch: numberValue(
          batchQueueConfig.maxItemsPerBatch,
          DEFAULT_CONFIG.translate.batchQueueConfig.maxItemsPerBatch,
          1,
          100,
        ),
      },
      translationNodeStyle: normalizeTranslationNodeStyle(translate.translationNodeStyle),
    },
    shortcut: normalizeShortcut(root.shortcut, DEFAULT_CONFIG.shortcut),
    modeShortcut: normalizeShortcut(root.modeShortcut, DEFAULT_CONFIG.modeShortcut),
    floatingButton: {
      side: floatingButton.side === "left" ? "left" : "right",
      position: numberValue(floatingButton.position, DEFAULT_CONFIG.floatingButton.position, 0.1, 0.9),
    },
  }
}

export function parseExportedConfig(json: string): Config {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error("配置文件不是有效的 JSON")
  }
  if (!isRecord(parsed)) throw new Error("配置文件格式无效")
  if (parsed.format !== "read-frog-userscript-config" || ![1, 2, 3, 4].includes(parsed.version as number)) {
    throw new Error("配置文件版本不受支持")
  }
  return normalizeConfig(parsed.config)
}

export function createExportedConfig(
  config: Config,
  options: { includeSecrets?: boolean } = {},
): ExportedConfig {
  const normalized = normalizeConfig(config)
  const exportedConfig = options.includeSecrets
    ? normalized
    : {
        ...normalized,
        providers: normalized.providers.map((provider): ProviderConfig => {
          if (provider.provider === "deepl") return { ...provider, apiKey: "" }
          const safeProvider = { ...provider, apiKey: "" }
          delete safeProvider.headers
          return safeProvider
        }),
      }
  return {
    format: "read-frog-userscript-config",
    version: 4,
    exportedAt: new Date().toISOString(),
    config: exportedConfig,
  }
}
