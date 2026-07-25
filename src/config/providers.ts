import type { Config, ProviderConfig } from "@/config/types"

export function getSelectedProvider(config: Config): ProviderConfig | undefined {
  return config.providers.find(
    (provider) => provider.id === config.selectedProviderId && provider.enabled,
  )
}

export function isProviderConfigured(provider: ProviderConfig | undefined): boolean {
  if (!provider || !provider.enabled) return false
  if (provider.provider === "deepl") return Boolean(provider.apiKey.trim())
  if (!provider.model.trim()) return false
  if ((provider.provider === "openai-compatible" || provider.provider === "openrouter") &&
    !provider.baseURL.trim()) return false
  return provider.provider === "openai-compatible" || Boolean(provider.apiKey.trim())
}

export function isSelectedProviderConfigured(config: Config): boolean {
  return isProviderConfigured(getSelectedProvider(config))
}
