import type { DeepLProviderConfig, LanguageCode, SourceLanguageCode } from "@/config/types"
import { request as defaultTransport } from "@/platform/http"
import type {
  HttpTransport,
  ProviderRequest,
  TranslationProvider,
} from "@/providers/types"

interface DeepLResponse {
  translations?: Array<{ text?: unknown }>
}

export function getDeepLBaseURL(apiKey: string): string {
  return apiKey.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com"
}

function deepLLanguage(code: LanguageCode, direction: "source" | "target"): string {
  if (code === "zh-CN") return direction === "target" ? "ZH-HANS" : "ZH"
  if (code === "zh-TW") return direction === "target" ? "ZH-HANT" : "ZH"
  return code.toUpperCase()
}

function deepLSourceLanguage(code: SourceLanguageCode): string | undefined {
  return code === "auto" ? undefined : deepLLanguage(code, "source")
}

export class DeepLProvider implements TranslationProvider {
  readonly supportsBatch = true

  constructor(
    private readonly config: Pick<DeepLProviderConfig, "apiKey">,
    private readonly transport: HttpTransport = defaultTransport,
  ) {}

  async translate(providerRequest: ProviderRequest): Promise<string[]> {
    const apiKey = this.config.apiKey.trim()
    if (!apiKey) throw new Error("请先配置 DeepL API Key")

    const response = await this.transport({
      url: `${getDeepLBaseURL(apiKey)}/v2/translate`,
      method: "POST",
      headers: {
        Authorization: `DeepL-Auth-Key ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: providerRequest.texts,
        source_lang: deepLSourceLanguage(providerRequest.sourceLanguage),
        target_lang: deepLLanguage(providerRequest.targetLanguage, "target"),
        ...(providerRequest.textFormat === "html" ? { tag_handling: "html" } : {}),
      }),
      timeoutMs: 60000,
      signal: providerRequest.signal,
    })

    let data: DeepLResponse
    try {
      data = JSON.parse(response.text) as DeepLResponse
    } catch (error) {
      throw new Error("DeepL API 返回了无效 JSON", { cause: error })
    }
    if (!Array.isArray(data.translations) || data.translations.length !== providerRequest.texts.length) {
      throw new Error("DeepL API 返回的翻译数量不匹配")
    }
    return data.translations.map((entry, index) => {
      if (typeof entry.text !== "string") throw new Error(`DeepL 第 ${index + 1} 项翻译无效`)
      return entry.text
    })
  }
}
