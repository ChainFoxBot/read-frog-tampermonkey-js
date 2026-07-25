import type { Config, ProviderConfig } from "@/config/types"
import { getSelectedProvider } from "@/config/providers"
import { AISDKProvider } from "@/providers/ai-sdk"
import { DeepLProvider } from "@/providers/deepl"
import type { TranslationProvider } from "@/providers/types"

export function createProviderFromConfig(provider: ProviderConfig): TranslationProvider {
  return provider.provider === "deepl"
    ? new DeepLProvider({ apiKey: provider.apiKey })
    : new AISDKProvider(provider)
}

export function createProvider(config: Config): TranslationProvider {
  const provider = getSelectedProvider(config)
  if (!provider) throw new Error("请选择已启用的翻译服务")
  return createProviderFromConfig(provider)
}
