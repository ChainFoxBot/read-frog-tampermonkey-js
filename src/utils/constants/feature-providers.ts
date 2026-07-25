import { getSelectedProvider } from "@/config/providers"
import type { Config } from "@/config/types"

export function resolveProviderConfig(config: Config, feature: "translate") {
  void feature
  return getSelectedProvider(config)
}
