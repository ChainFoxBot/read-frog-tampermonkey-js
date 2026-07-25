import type { LLMProviderConfig, ProviderConfig } from "@/config/types"
import { gmFetch } from "@/platform/gm-fetch"
import { AISDKProvider } from "@/providers/ai-sdk"
import { DeepLProvider } from "@/providers/deepl"
import { getEffectiveProviderHeaders } from "@/providers/options"
import type { ProviderRequest } from "@/providers/types"

const CONNECTION_TEST_REQUEST: ProviderRequest = {
  texts: ["Hello"],
  sourceLanguage: "en",
  targetLanguage: "zh-CN",
  textFormat: "plain",
  isBatch: false,
  customPromptsConfig: { promptId: null, patterns: [] },
}

function modelsURL(baseURL: string): string {
  const normalized = baseURL.trim().replace(/\/+$/, "")
  const url = new URL(normalized)
  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]"
  if (url.protocol !== "https:" && !(isLocal && url.protocol === "http:")) {
    throw new Error("API Base URL 必须使用 HTTPS；仅本机 localhost 可使用 HTTP")
  }
  return normalized.endsWith("/models") ? normalized : `${normalized}/models`
}

function modelIds(value: unknown): string[] {
  if (!value || typeof value !== "object") return []
  const data = (value as { data?: unknown }).data
  if (!Array.isArray(data)) return []
  return [...new Set(data.flatMap((item) => (
    item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string"
      ? [(item as { id: string }).id.trim()]
      : []
  )).filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

export async function fetchProviderModels(
  config: LLMProviderConfig,
  fetch: typeof globalThis.fetch = gmFetch,
): Promise<string[]> {
  const headers = new Headers(getEffectiveProviderHeaders(config))
  if (config.apiKey.trim()) headers.set("Authorization", `Bearer ${config.apiKey.trim()}`)
  const response = await fetch(modelsURL(config.baseURL), { method: "GET", headers })
  if (!response.ok) throw new Error(`模型列表请求失败：HTTP ${response.status}`)
  let parsed: unknown
  try {
    parsed = await response.json()
  } catch (error) {
    throw new Error("模型列表返回了无效 JSON", { cause: error })
  }
  const models = modelIds(parsed)
  if (models.length === 0) throw new Error("模型列表中没有可用的模型 ID")
  return models
}

export async function testProviderConnection(
  config: ProviderConfig,
  fetch: typeof globalThis.fetch = gmFetch,
): Promise<void> {
  if (config.provider === "deepl") {
    await new DeepLProvider({ apiKey: config.apiKey }).translate(CONNECTION_TEST_REQUEST)
    return
  }
  await new AISDKProvider(config, fetch).translate(CONNECTION_TEST_REQUEST)
}
