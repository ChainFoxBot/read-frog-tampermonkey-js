import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config } from "@/config/types"
import { normalizeConfig } from "@/config/validate"

export const CONFIG_KEY = "read-frog-userscript:config"
const CACHE_KEY = "read-frog-userscript:translation-cache"
const SUMMARY_CACHE_KEY = "read-frog-userscript:summary-cache"

export async function loadConfig(): Promise<Config> {
  const stored = await GM.getValue<unknown>(CONFIG_KEY, DEFAULT_CONFIG)
  return normalizeConfig(stored)
}

export async function saveConfig(config: Config): Promise<Config> {
  const normalized = normalizeConfig(config)
  await GM.setValue(CONFIG_KEY, normalized)
  return normalized
}

type ConfigChangeListener = (config: Config) => void

type ModernStorageListenerAPI = {
  addValueChangeListener?: (
    name: string,
    listener: Tampermonkey.ValueChangeListener,
  ) => Promise<number>
  removeValueChangeListener?: (listenerId: number) => Promise<void>
}

export function onRemoteConfigChange(listener: ConfigChangeListener): () => void {
  let disposed = false
  let remove: (() => void) | null = null
  const handleChange: Tampermonkey.ValueChangeListener = (_name, _oldValue, newValue, remote) => {
    if (remote) listener(normalizeConfig(newValue))
  }
  const registerLegacyListener = () => {
    if (typeof GM_addValueChangeListener !== "function") return
    const listenerId = GM_addValueChangeListener(CONFIG_KEY, handleChange)
    const unregister = () => {
      if (typeof GM_removeValueChangeListener === "function") {
        GM_removeValueChangeListener(listenerId)
      }
    }
    if (disposed) unregister()
    else remove = unregister
  }
  const modern = typeof GM === "undefined"
    ? undefined
    : GM as typeof GM & ModernStorageListenerAPI

  if (typeof modern?.addValueChangeListener === "function") {
    void modern.addValueChangeListener(CONFIG_KEY, handleChange).then((listenerId) => {
      const unregister = () => {
        if (typeof modern.removeValueChangeListener === "function") {
          void modern.removeValueChangeListener(listenerId).catch(() => undefined)
        }
      }
      if (disposed) unregister()
      else remove = unregister
    }).catch(() => registerLegacyListener())
  } else {
    registerLegacyListener()
  }

  return () => {
    disposed = true
    remove?.()
  }
}

export async function loadCacheValue<T>(fallback: T): Promise<T> {
  return await GM.getValue<T>(CACHE_KEY, fallback)
}

export async function saveCacheValue<T>(value: T): Promise<void> {
  await GM.setValue(CACHE_KEY, value)
}

export async function clearCacheValue(): Promise<void> {
  await Promise.all([
    GM.deleteValue(CACHE_KEY),
    GM.deleteValue(SUMMARY_CACHE_KEY),
  ])
}

export async function loadSummaryCache<T>(fallback: T): Promise<T> {
  return await GM.getValue<T>(SUMMARY_CACHE_KEY, fallback)
}

export async function saveSummaryCache<T>(value: T): Promise<void> {
  await GM.setValue(SUMMARY_CACHE_KEY, value)
}
