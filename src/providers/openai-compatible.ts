import type { OpenAICompatibleProviderConfig } from "@/config/types"
import { request as defaultTransport } from "@/platform/http"
import { createTranslatePrompt } from "@/providers/prompt"
import type {
  HttpTransport,
  ProviderRequest,
  TranslationProvider,
} from "@/providers/types"

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: unknown } }>
}

export function createChatCompletionsURL(baseURL: string): string {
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
  return normalized.endsWith("/chat/completions") ? normalized : `${normalized}/chat/completions`
}

export class OpenAICompatibleProvider implements TranslationProvider {
  readonly supportsBatch = true

  constructor(
    private readonly config: Pick<OpenAICompatibleProviderConfig, "apiKey" | "baseURL" | "model">,
    private readonly transport: HttpTransport = defaultTransport,
  ) {}

  async translate(providerRequest: ProviderRequest): Promise<string[]> {
    const apiKey = this.config.apiKey.trim()
    const model = this.config.model.trim()
    const baseURL = this.config.baseURL.trim()
    if (!apiKey) throw new Error("请先配置 OpenAI-compatible API Key")
    if (!baseURL) throw new Error("请先配置 API Base URL")
    if (!model) throw new Error("请先配置模型名称")

    const prompt = createTranslatePrompt(
      providerRequest.texts,
      providerRequest.targetLanguage,
      providerRequest.textFormat,
    )
    const response = await this.transport({
      url: createChatCompletionsURL(baseURL),
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        stream: false,
        temperature: 0.2,
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
      }),
      timeoutMs: Math.min(120000, 20000 + prompt.user.length * 15),
      signal: providerRequest.signal,
    })

    let data: ChatCompletionResponse
    try {
      data = JSON.parse(response.text) as ChatCompletionResponse
    } catch (error) {
      throw new Error("OpenAI-compatible API 返回了无效 JSON", { cause: error })
    }
    const content = data.choices?.[0]?.message?.content
    if (typeof content !== "string") {
      throw new Error("OpenAI-compatible API 响应中缺少 choices[0].message.content")
    }

    return [content.trim()]
  }
}
