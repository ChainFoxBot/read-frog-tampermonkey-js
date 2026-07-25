import { DEFAULT_CONFIG } from "@/config/defaults"
import type { OpenAICompatibleProviderConfig } from "@/config/types"
import { AISDKProvider } from "@/providers/ai-sdk"
import { fetchProviderModels, testProviderConnection } from "@/providers/connection"
import { DeepLProvider, getDeepLBaseURL } from "@/providers/deepl"
import {
  createChatCompletionsURL,
  OpenAICompatibleProvider,
} from "@/providers/openai-compatible"
import {
  getEffectiveProviderHeaders,
  getEffectiveProviderOptions,
  getRecommendedProviderOptions,
} from "@/providers/options"
import { providerCacheIdentity, type HttpTransport } from "@/providers/types"

const request = {
  texts: ["Hello"],
  sourceLanguage: "en" as const,
  targetLanguage: "zh-CN" as const,
  textFormat: "plain" as const,
  isBatch: false,
  customPromptsConfig: { promptId: null, patterns: [] },
}

describe("translation providers", () => {
  it("selects DeepL Free and Pro endpoints from the key", () => {
    expect(getDeepLBaseURL("key:fx")).toBe("https://api-free.deepl.com")
    expect(getDeepLBaseURL("key")).toBe("https://api.deepl.com")
  })

  it("rejects insecure remote OpenAI-compatible endpoints", () => {
    expect(() => createChatCompletionsURL("http://api.example.com/v1")).toThrow("必须使用 HTTPS")
    expect(createChatCompletionsURL("http://localhost:11434/v1")).toBe(
      "http://localhost:11434/v1/chat/completions",
    )
  })

  it("sends OpenAI-compatible Chat Completions requests", async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue({
      status: 200,
      statusText: "OK",
      headers: {},
      text: JSON.stringify({ choices: [{ message: { content: "你好" } }] }),
      finalUrl: "https://api.example.com/v1/chat/completions",
    })
    const provider = new OpenAICompatibleProvider(
      { apiKey: "secret", baseURL: "https://api.example.com/v1", model: "model" },
      transport,
    )

    await expect(provider.translate(request)).resolves.toEqual(["你好"])
    expect(transport).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://api.example.com/v1/chat/completions",
        method: "POST",
      }),
    )
    const call = transport.mock.calls[0]
    expect(call).toBeDefined()
    const body = JSON.parse(call?.[0].body ?? "{}") as Record<string, unknown>
    expect(body).toMatchObject({ model: "model", stream: false })
  })

  it("merges Custom Provider extra body without overriding translation fields", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation((_input, init) => {
      const rawBody = init?.body
      const body = JSON.parse(typeof rawBody === "string" ? rawBody : "{}") as Record<string, unknown>
      expect(body).toMatchObject({
        model: "test-model",
        reasoning_effort: "high",
      })
      expect(body.messages).toEqual(expect.any(Array))
      expect(body.model).not.toBe("overridden-model")
      return Promise.resolve(new Response(JSON.stringify({
        id: "chatcmpl-test",
        created: 1,
        model: "test-model",
        choices: [{
          index: 0,
          finish_reason: "stop",
          message: { role: "assistant", content: "你好" },
        }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }))
    })
    const config: OpenAICompatibleProviderConfig = {
      id: "custom-test",
      name: "Custom Provider",
      enabled: true,
      provider: "openai-compatible",
      apiKey: "",
      baseURL: "https://api.example.com/v1",
      model: "test-model",
      isCustomModel: true,
      extraBody: {
        reasoning_effort: "high",
        model: "overridden-model",
        messages: [],
      },
    }

    await expect(new AISDKProvider(config, fetch).translate(request)).resolves.toEqual(["你好"])
    expect(fetch).toHaveBeenCalledOnce()
    const fetchInput = fetch.mock.calls[0]?.[0]
    const requestURL = fetchInput instanceof Request ? fetchInput.url : fetchInput?.toString()
    expect(requestURL).toBe("https://api.example.com/v1/chat/completions")
  })

  it("uses SDK default endpoints when built-in Base URL is blank", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(JSON.stringify({
      id: "resp-openai",
      created_at: 1,
      model: "gpt-4.1-mini",
      output: [{
        type: "message",
        role: "assistant",
        id: "msg-test",
        content: [{ type: "output_text", text: "你好", annotations: [] }],
      }],
      usage: { input_tokens: 1, output_tokens: 1 },
    }), { status: 200, headers: { "Content-Type": "application/json" } }))
    const provider = structuredClone(DEFAULT_CONFIG.providers.find((item) => item.provider === "openai"))
    if (!provider || provider.provider !== "openai") throw new Error("missing OpenAI")
    provider.apiKey = "test-key"
    provider.baseURL = ""
    provider.model = "gpt-4.1-mini"

    await expect(new AISDKProvider(provider, fetch).translate(request)).resolves.toEqual(["你好"])
    const input = fetch.mock.calls[0]?.[0]
    expect(input instanceof Request ? input.url : input?.toString()).toContain("api.openai.com")
  })

  it("maps recommended and explicit AI SDK provider options", () => {
    expect(getRecommendedProviderOptions("deepseek-v4-flash")).toEqual({
      thinking: { type: "disabled" },
    })
    expect(getRecommendedProviderOptions("gemini-2.5-flash")).toEqual({
      thinkingConfig: { thinkingBudget: 0, includeThoughts: false },
    })
    expect(getRecommendedProviderOptions("claude-haiku-4-5")).toEqual({
      thinking: { type: "disabled" },
    })
    const custom = structuredClone(DEFAULT_CONFIG.providers.find(
      (provider) => provider.provider === "openrouter",
    ))
    if (!custom || custom.provider !== "openrouter") throw new Error("missing OpenRouter")
    custom.providerOptions = { reasoning_effort: "low", verbosity: "high" }
    expect(getEffectiveProviderOptions(custom)).toEqual({
      openrouter: { reasoningEffort: "low", textVerbosity: "high" },
    })
    custom.providerOptions = {}
    expect(getEffectiveProviderOptions(custom)).toEqual({ openrouter: {} })
  })

  it("uses default OpenRouter headers only when headers are not explicitly saved", () => {
    const config = structuredClone(DEFAULT_CONFIG.providers.find(
      (provider) => provider.provider === "openrouter",
    ))
    if (!config || config.provider !== "openrouter") throw new Error("missing OpenRouter")
    expect(getEffectiveProviderHeaders(config)).toMatchObject({
      "HTTP-Referer": "https://readfrog.app",
      "X-OpenRouter-Title": "Read Frog",
    })
    config.headers = {}
    expect(getEffectiveProviderHeaders(config)).toBeUndefined()
    config.headers = { "X-Custom": "value" }
    expect(getEffectiveProviderHeaders(config)).toEqual({ "X-Custom": "value" })
  })

  it("sends DeepSeek reasoning, temperature, provider options, and custom headers", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation((_input, init) => {
      const headers = new Headers(init?.headers)
      expect(headers.get("x-test")).toBe("provider-header")
      const rawBody = init?.body
      const body = JSON.parse(typeof rawBody === "string" ? rawBody : "{}") as Record<string, unknown>
      expect(body).toMatchObject({
        model: "deepseek-v4-flash",
        temperature: 0.35,
        reasoning_effort: "high",
        thinking: { type: "enabled" },
      })
      return Promise.resolve(new Response(JSON.stringify({
        id: "chatcmpl-deepseek",
        created: 1,
        model: "deepseek-v4-flash",
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "你好" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
    })
    const provider = structuredClone(DEFAULT_CONFIG.providers.find(
      (item) => item.provider === "deepseek",
    ))
    if (!provider || provider.provider !== "deepseek") throw new Error("missing DeepSeek")
    provider.apiKey = "test-key"
    provider.reasoning = "high"
    provider.temperature = 0.35
    provider.providerOptions = { thinking: { type: "enabled" } }
    provider.headers = { "X-Test": "provider-header" }

    await expect(new AISDKProvider(provider, fetch).translate(request)).resolves.toEqual(["你好"])
  })

  it("fetches and filters compatible Provider models on explicit request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input
      expect(url).toBe("https://openrouter.ai/api/v1/models")
      const headers = new Headers(init?.headers)
      expect(headers.get("authorization")).toBe("Bearer test-key")
      expect(headers.get("http-referer")).toBe("https://readfrog.app")
      return Promise.resolve(new Response(JSON.stringify({
        data: [{ id: "model-b" }, { id: "model-a" }, { id: "model-a" }, { name: "ignored" }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
    })
    const config = structuredClone(DEFAULT_CONFIG.providers.find(
      (provider) => provider.provider === "openrouter",
    ))
    if (!config || config.provider !== "openrouter") throw new Error("missing OpenRouter")
    config.apiKey = "test-key"

    await expect(fetchProviderModels(config, fetch)).resolves.toEqual(["model-a", "model-b"])
  })

  it("tests an LLM Provider with a minimal translation request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(JSON.stringify({
      id: "chatcmpl-test",
      created: 1,
      model: "x-ai/grok-4-fast:free",
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "你好" } }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }), { status: 200, headers: { "Content-Type": "application/json" } }))
    const config = structuredClone(DEFAULT_CONFIG.providers.find(
      (provider) => provider.provider === "openrouter",
    ))
    if (!config || config.provider !== "openrouter") throw new Error("missing OpenRouter")
    config.apiKey = "test-key"

    await expect(testProviderConnection(config, fetch)).resolves.toBeUndefined()
    expect(fetch).toHaveBeenCalledOnce()
  })

  it("sends OpenRouter headers and extra body options", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation((_input, init) => {
      const rawBody = init?.body
      const body = JSON.parse(typeof rawBody === "string" ? rawBody : "{}") as Record<string, unknown>
      expect(body.model).toBe("x-ai/grok-4-fast:free")
      expect(body.reasoning_effort).toBe("high")
      return Promise.resolve(new Response(JSON.stringify({
        id: "chatcmpl-openrouter",
        created: 1,
        model: "x-ai/grok-4-fast:free",
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "你好" } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
    })
    const config = {
      id: "openrouter-test",
      name: "OpenRouter",
      enabled: true,
      provider: "openrouter" as const,
      apiKey: "test-key",
      baseURL: "https://openrouter.ai/api/v1",
      model: "x-ai/grok-4-fast:free",
      isCustomModel: false,
      extraBody: { reasoning_effort: "high" },
    }

    await expect(new AISDKProvider(config, fetch).translate(request)).resolves.toEqual(["你好"])
    const fetchCall = fetch.mock.calls[0]
    expect(fetchCall?.[1]?.headers).toMatchObject({
      "http-referer": "https://readfrog.app",
      "x-openrouter-title": "Read Frog",
    })
  })

  it("includes all non-secret Provider request settings in the cache identity", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const selected = config.providers.find((provider) => provider.id === config.selectedProviderId)
    if (!selected || selected.provider !== "openrouter") throw new Error("missing selected Provider")
    const baseIdentity = providerCacheIdentity(config)
    selected.temperature = 0.4
    const temperatureIdentity = providerCacheIdentity(config)
    expect(temperatureIdentity).not.toBe(baseIdentity)
    selected.providerOptions = { reasoningEffort: "low" }
    const optionsIdentity = providerCacheIdentity(config)
    expect(optionsIdentity).not.toBe(temperatureIdentity)
    selected.headers = { "X-Test": "value" }
    const headersIdentity = providerCacheIdentity(config)
    expect(headersIdentity).not.toBe(optionsIdentity)
    selected.apiKey = "new-secret"
    expect(providerCacheIdentity(config)).toBe(headersIdentity)
  })

  it("includes Custom Provider extra body in the cache identity", () => {
    const baseConfig = structuredClone(DEFAULT_CONFIG)
    const custom = {
      id: "custom-test",
      name: "Custom Provider",
      enabled: true,
      provider: "openai-compatible" as const,
      apiKey: "",
      baseURL: "https://api.example.com/v1",
      model: "model",
      isCustomModel: true,
      extraBody: { reasoning_effort: "low" },
    }
    baseConfig.providers.push(custom)
    baseConfig.selectedProviderId = custom.id
    const lowIdentity = providerCacheIdentity(baseConfig)
    custom.extraBody = { reasoning_effort: "high" }

    expect(providerCacheIdentity(baseConfig)).not.toBe(lowIdentity)
  })

  it("sends DeepL official API requests", async () => {
    const transport = vi.fn<HttpTransport>().mockResolvedValue({
      status: 200,
      statusText: "OK",
      headers: {},
      text: JSON.stringify({ translations: [{ text: "你好" }] }),
      finalUrl: "https://api-free.deepl.com/v2/translate",
    })
    const provider = new DeepLProvider({ apiKey: "secret:fx" }, transport)

    await expect(provider.translate(request)).resolves.toEqual(["你好"])
    expect(transport).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://api-free.deepl.com/v2/translate" }),
    )
  })
})
