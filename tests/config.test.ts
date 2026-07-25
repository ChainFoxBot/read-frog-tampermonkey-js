import { DEFAULT_CONFIG } from "@/config/defaults"
import { createExportedConfig, normalizeConfig, parseExportedConfig } from "@/config/validate"

describe("config validation", () => {
  it("uses OpenRouter by default without creating a Custom Provider", () => {
    expect(DEFAULT_CONFIG.providers.map((provider) => provider.provider)).toEqual([
      "openrouter",
      "openai",
      "deepseek",
      "xai",
      "deepl",
    ])
    expect(DEFAULT_CONFIG.providers.some((provider) => provider.provider === "openai-compatible")).toBe(false)
    expect(DEFAULT_CONFIG.selectedProviderId).toBe("openrouter-default")
  })

  it("normalizes providers, prompts, context settings, and bounded values", () => {
    const config = normalizeConfig({
      language: { sourceCode: "en", targetCode: "ja" },
      providers: [{
        id: "custom",
        name: "Custom",
        enabled: true,
        provider: "openai-compatible",
        apiKey: "test-key",
        baseURL: "https://api.example.com/v1",
        model: "test-model",
        extraBody: {
          reasoning_effort: "high",
          invalid: Number.POSITIVE_INFINITY,
          __proto__: { polluted: true },
        },
      }],
      selectedProviderId: "custom",
      translate: {
        mode: "translationOnly",
        enableAIContentAware: true,
        customPromptsConfig: {
          promptId: "prompt-1",
          patterns: [{
            id: "prompt-1",
            name: "My prompt",
            systemPrompt: "Translate {{targetLanguage}}",
            prompt: "{{input}}",
          }],
        },
        requestQueueConfig: { rate: 500, capacity: 0 },
      },
    })

    expect(config.schemaVersion).toBe(4)
    expect(config.language).toEqual({ sourceCode: "en", targetCode: "ja" })
    expect(config.selectedProviderId).toBe("custom")
    expect(config.providers.find((provider) => provider.id === "custom")).toMatchObject({
      provider: "openai-compatible",
      apiKey: "test-key",
      extraBody: { reasoning_effort: "high" },
    })
    expect(config.providers.some((provider) => provider.provider === "openrouter")).toBe(true)
    expect(config.translate.enableAIContentAware).toBe(true)
    expect(config.translate.customPromptsConfig.promptId).toBe("prompt-1")
    expect(config.translate.mode).toBe("translationOnly")
    expect(config.translate.requestQueueConfig).toEqual({ rate: 100, capacity: 1 })
  })

  it("migrates legacy schema-v1 provider credentials", () => {
    const config = normalizeConfig({
      schemaVersion: 1,
      provider: {
        kind: "deepl",
        openAICompatible: {
          apiKey: "legacy-custom-key",
          baseURL: "https://legacy.example.com/v1",
          model: "legacy-model",
        },
        deepl: { apiKey: "legacy-deepl-key" },
      },
    })

    expect(config.schemaVersion).toBe(4)
    expect(config.selectedProviderId).toBe("deepl-default")
    expect(config.providers.find((provider) => provider.id === "custom-default")).toMatchObject({
      apiKey: "legacy-custom-key",
      baseURL: "https://legacy.example.com/v1",
      model: "legacy-model",
    })
    expect(config.providers.find((provider) => provider.id === "deepl-default")?.apiKey).toBe(
      "legacy-deepl-key",
    )
    expect(config.providers.some((provider) => provider.provider === "openrouter")).toBe(true)
  })

  it("keeps an unconfigured legacy default from becoming an active anonymous endpoint", () => {
    const config = normalizeConfig({
      schemaVersion: 1,
      provider: {
        kind: "openai-compatible",
        openAICompatible: {
          apiKey: "",
          baseURL: "https://api.openai.com/v1",
          model: "gpt-4.1-mini",
        },
      },
    })
    const custom = config.providers.find((provider) => provider.id === "custom-default")

    expect(custom).toMatchObject({ provider: "openai-compatible", model: "" })
  })

  it("preserves schema-v3 values while adding schema-v4 defaults", () => {
    const config = normalizeConfig({
      schemaVersion: 3,
      providers: [{
        id: "deepseek-default",
        name: "DeepSeek old",
        enabled: true,
        provider: "deepseek",
        apiKey: "test-key",
        baseURL: "https://legacy.deepseek.example",
        model: "deepseek-chat",
      }],
      selectedProviderId: "deepseek-default",
      translate: {
        mode: "translationOnly",
        page: {
          range: "all",
          minCharactersPerNode: 2,
          minWordsPerNode: 3,
          enableTargetLanguageSkip: false,
          preload: { margin: 600, threshold: 0.1 },
        },
        requestQueueConfig: { rate: 3, capacity: 3 },
        batchQueueConfig: { maxCharactersPerBatch: 8000, maxItemsPerBatch: 20 },
        translationNodeStyle: {
          preset: "border",
          isCustom: true,
          customCSS: "[data-read-frog-custom-translation-style] { color: red; }",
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
    })

    expect(config.schemaVersion).toBe(4)
    expect(config.providers.find((provider) => provider.id === "deepseek-default")).toMatchObject({
      name: "DeepSeek old",
      baseURL: "https://legacy.deepseek.example",
      model: "deepseek-chat",
      reasoning: "none",
    })
    expect(config.translate.page).toMatchObject({
      range: "all",
      minCharactersPerNode: 2,
      minWordsPerNode: 3,
      enableTargetLanguageSkip: false,
      skipLanguages: [],
      preload: { margin: 600, threshold: 0.1 },
    })
    expect(config.translate.requestQueueConfig).toEqual({ rate: 3, capacity: 3 })
    expect(config.translate.batchQueueConfig).toEqual({
      maxCharactersPerBatch: 8000,
      maxItemsPerBatch: 20,
    })
    expect(config.translate.translationNodeStyle).toEqual({
      preset: "border",
      textColor: "#272a36",
      isCustom: true,
      customCSS: "[data-read-frog-custom-translation-style] { color: red; }",
    })
    expect(config.shortcut.code).toBe("KeyT")
    expect(config.modeShortcut).toMatchObject({ code: "KeyM", alt: true, shift: true })
    expect(config.languageDetection).toEqual({ mode: "basic", providerId: null })
  })

  it("uses upstream defaults for fresh schema-v4 fields", () => {
    expect(DEFAULT_CONFIG.schemaVersion).toBe(4)
    expect(DEFAULT_CONFIG.languageDetection).toEqual({ mode: "basic", providerId: null })
    expect(DEFAULT_CONFIG.translate.page).toMatchObject({
      range: "all",
      minCharactersPerNode: 0,
      minWordsPerNode: 0,
      enableTargetLanguageSkip: true,
      skipLanguages: [],
      preload: { margin: 1000, threshold: 0 },
    })
    expect(DEFAULT_CONFIG.translate.requestQueueConfig).toEqual({ rate: 8, capacity: 20 })
    expect(DEFAULT_CONFIG.translate.batchQueueConfig).toEqual({
      maxCharactersPerBatch: 1200,
      maxItemsPerBatch: 12,
    })
    expect(DEFAULT_CONFIG.translate.translationNodeStyle).toMatchObject({
      preset: "textColor",
      textColor: "#272a36",
    })
    expect(normalizeConfig({
      translate: { translationNodeStyle: { textColor: "#AABBCC" } },
    }).translate.translationNodeStyle.textColor).toBe("#aabbcc")
    expect(normalizeConfig({
      translate: { translationNodeStyle: { textColor: "blue" } },
    }).translate.translationNodeStyle.textColor).toBe("#272a36")
  })

  it("normalizes provider advanced settings and protected records", () => {
    const config = normalizeConfig({
      providers: [{
        id: "openai-default",
        name: "OpenAI",
        description: "Fast model",
        enabled: true,
        provider: "openai",
        apiKey: "test-key",
        baseURL: "https://api.openai.com/v1",
        model: "gpt-5.4-mini",
        isCustomModel: false,
        reasoning: "high",
        temperature: 0.25,
        providerOptions: { reasoningEffort: "low", bad: Number.POSITIVE_INFINITY },
        headers: { "X-Test": "ok", Authorization: 42 },
      }],
      selectedProviderId: "openai-default",
    })

    expect(config.providers.find((provider) => provider.id === "openai-default")).toMatchObject({
      description: "Fast model",
      isCustomModel: false,
      reasoning: "high",
      temperature: 0.25,
      providerOptions: { reasoningEffort: "low" },
      headers: { "X-Test": "ok" },
    })
  })

  it("falls back from invalid LLM language detection providers", () => {
    const config = normalizeConfig({
      providers: [DEFAULT_CONFIG.providers.find((provider) => provider.provider === "deepl")],
      languageDetection: { mode: "llm", providerId: "deepl-default" },
    })

    expect(config.languageDetection).toEqual({ mode: "basic", providerId: null })
  })

  it("preserves multiple Custom Providers in schema-v2 configs", () => {
    const config = normalizeConfig({
      schemaVersion: 2,
      providers: [
        {
          id: "custom-a",
          name: "Local LLM",
          enabled: true,
          provider: "openai-compatible",
          apiKey: "",
          baseURL: "http://localhost:11434/v1",
          model: "model-a",
          extraBody: {},
        },
        {
          id: "custom-b",
          name: "Proxy LLM",
          enabled: true,
          provider: "openai-compatible",
          apiKey: "test-key",
          baseURL: "https://proxy.example/v1",
          model: "model-b",
          extraBody: { reasoning_effort: "high" },
        },
      ],
      selectedProviderId: "custom-b",
    })

    expect(config.providers.filter((provider) => provider.provider === "openai-compatible")).toHaveLength(2)
    expect(config.selectedProviderId).toBe("custom-b")
  })

  it("does not recreate a Provider deleted from a schema-v4 config", () => {
    const config = normalizeConfig({
      ...DEFAULT_CONFIG,
      providers: DEFAULT_CONFIG.providers.filter((provider) => provider.provider !== "openrouter"),
      selectedProviderId: "openai-default",
    })

    expect(config.providers.some((provider) => provider.provider === "openrouter")).toBe(false)
    expect(config.selectedProviderId).toBe("openai-default")
  })

  it("accepts upstream minimum request and batch values", () => {
    const config = normalizeConfig({
      translate: {
        requestQueueConfig: { rate: 0.01, capacity: 1 },
        batchQueueConfig: { maxCharactersPerBatch: 1, maxItemsPerBatch: 1 },
      },
    })

    expect(config.translate.requestQueueConfig).toEqual({ rate: 0.01, capacity: 1 })
    expect(config.translate.batchQueueConfig).toEqual({
      maxCharactersPerBatch: 1,
      maxItemsPerBatch: 1,
    })
  })

  it("deduplicates provider ids", () => {
    const provider = DEFAULT_CONFIG.providers[0]
    const config = normalizeConfig({
      providers: [provider, provider],
      selectedProviderId: provider?.id,
    })

    expect(config.providers.map((item) => item.id).slice(0, 2)).toEqual([
      "openrouter-default",
      "openrouter-default-2",
    ])
  })

  it("drops unsafe custom CSS during config normalization", () => {
    const config = normalizeConfig({
      translate: {
        translationNodeStyle: {
          isCustom: true,
          customCSS: "body { display: none; }",
        },
      },
    })

    expect(config.translate.translationNodeStyle.customCSS).toBeNull()
  })

  it("redacts provider secrets from standard exports", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const provider = config.providers.find((item) => item.provider !== "deepl")
    if (!provider) throw new Error("Missing LLM provider")
    provider.apiKey = "private-key"
    provider.headers = { "X-Private-Token": "private-header" }

    const exported = createExportedConfig(config)
    const exportedProvider = exported.config.providers.find((item) => item.id === provider.id)

    expect(exportedProvider?.apiKey).toBe("")
    expect(exportedProvider && exportedProvider.provider !== "deepl" ? exportedProvider.headers : undefined)
      .toBeUndefined()
  })

  it("round-trips explicit secret backups including the translation color", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.translate.translationNodeStyle.textColor = "#445566"
    const provider = config.providers.find((item) => item.provider !== "deepl")
    if (provider) provider.apiKey = "private-key"
    const exported = createExportedConfig(config, { includeSecrets: true })
    expect(parseExportedConfig(JSON.stringify(exported))).toEqual(config)
  })

  it("accepts legacy version-one and version-two exports", () => {
    const legacyV1 = parseExportedConfig(JSON.stringify({
      format: "read-frog-userscript-config",
      version: 1,
      config: {
        provider: {
          kind: "openai-compatible",
          openAICompatible: {
            apiKey: "legacy-key",
            baseURL: "https://api.example.com/v1",
            model: "legacy-model",
          },
        },
      },
    }))
    const legacyV2 = parseExportedConfig(JSON.stringify({
      format: "read-frog-userscript-config",
      version: 2,
      config: DEFAULT_CONFIG,
    }))
    expect(legacyV1.selectedProviderId).toBe("custom-default")
    expect(legacyV2.schemaVersion).toBe(4)
  })

  it("rejects unknown export formats", () => {
    expect(() => parseExportedConfig('{"format":"other","version":1}')).toThrow(
      "配置文件版本不受支持",
    )
  })
})
