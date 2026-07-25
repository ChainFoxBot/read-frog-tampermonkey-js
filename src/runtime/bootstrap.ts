import { isSelectedProviderConfigured } from "@/config/providers"
import type { Config } from "@/config/types"
import { registerSettingsMenu } from "@/platform/menu"
import { createSettingsChannel, type SettingsChannel } from "@/platform/settings-channel"
import {
  claimSettingsDocument,
  openSettingsTab,
  settingsPageSessionId,
  type SettingsTabHandle,
} from "@/platform/settings-tab"
import { loadConfig, onRemoteConfigChange, saveConfig } from "@/platform/storage"
import { PageTranslationManager } from "@/runtime/page-translation"
import { translationContractIdentity } from "@/runtime/translation-contract"
import { bindUrlChange } from "@/runtime/url-change"
import { TranslationService } from "@/translation/service"
import { mountUI } from "@/ui/mount"
import { SettingsTab } from "@/ui/settings"
import { bindShortcuts } from "@/ui/shortcut"
import { logger } from "@/utils/logger"

const BOOTSTRAP_MARKER = "__READ_FROG_USERSCRIPT_BOOTSTRAPPED__"

declare global {
  interface Window {
    [BOOTSTRAP_MARKER]?: boolean
  }
}

export async function bootstrap(): Promise<void> {
  if (window.top !== window.self || window[BOOTSTRAP_MARKER]) return
  window[BOOTSTRAP_MARKER] = true

  const sessionId = settingsPageSessionId()
  if (sessionId) {
    await bootstrapSettingsPage(sessionId)
    return
  }
  if (!document.body) {
    await new Promise<void>((resolve) => {
      document.addEventListener("DOMContentLoaded", () => resolve(), { once: true })
    })
  }
  if (!document.body) return
  await bootstrapPage()
}

async function bootstrapSettingsPage(sessionId: string): Promise<void> {
  const settingsWindow = claimSettingsDocument()
  let channel: SettingsChannel | null = null
  try {
    const config = await loadConfig()
    channel = createSettingsChannel(sessionId)
    const settings = new SettingsTab({
      config,
      onSave: async (next) => {
        await saveConfig(next)
      },
      onClearCache: async () => {
        await Promise.all([
          GM.deleteValue("read-frog-userscript:translation-cache"),
          GM.deleteValue("read-frog-userscript:summary-cache"),
        ])
      },
      detectPageLanguage: channel.detectPageLanguage,
      onDetectedLanguageChange: channel.onDetectedLanguageChange,
      onClose: () => undefined,
    })
    settings.open(settingsWindow)
    window.addEventListener("pagehide", () => {
      channel?.close()
      window[BOOTSTRAP_MARKER] = false
    }, { once: true })
  } catch (error) {
    channel?.close()
    logger.error("初始化设置页面失败", error)
    const doc = settingsWindow.document
    doc.title = "Read Frog 设置"
    doc.body.replaceChildren()
    const message = doc.createElement("p")
    message.textContent = "Read Frog 设置加载失败，请关闭此标签页后重试。"
    doc.body.append(message)
  }
}

async function bootstrapPage(): Promise<void> {
  const config = await loadConfig()
  const service = new TranslationService(config)
  const manager = new PageTranslationManager(config, service)
  let currentConfig = config
  let ui: ReturnType<typeof mountUI> | null = null
  let unbindShortcuts: () => void = () => undefined
  let unregisterRemoteConfigChange: () => void = () => undefined
  let settingsChannel: SettingsChannel | null = null
  let settingsTab: SettingsTabHandle | null = null
  let settingsOpening = false

  const bindCurrentShortcuts = () => {
    unbindShortcuts()
    unbindShortcuts = bindShortcuts(currentConfig, {
      onToggleTranslation: () => {
        void manager.toggle().catch((error) => logger.error("快捷键切换翻译失败", error))
      },
      onToggleMode: () => {
        const mode = currentConfig.translate.mode === "bilingual" ? "translationOnly" : "bilingual"
        void save({
          ...currentConfig,
          translate: { ...currentConfig.translate, mode },
        }).then(() => {
          if (manager.isActive) return manager.restart()
        }).catch((error) => logger.error("快捷键切换显示模式失败", error))
      },
    })
  }

  const applyConfig = (nextConfig: Config) => {
    const previous = currentConfig
    currentConfig = nextConfig
    manager.updateConfig(currentConfig)
    ui?.updateConfig(currentConfig)
    bindCurrentShortcuts()
    if (!manager.isActive || translationContractIdentity(previous) === translationContractIdentity(currentConfig)) {
      return
    }
    if (isSelectedProviderConfigured(currentConfig)) {
      void manager.restart().catch((error) => logger.error("设置更新后重启翻译失败", error))
    } else {
      manager.stop()
    }
  }
  const save = async (nextConfig: Config) => {
    applyConfig(await saveConfig(nextConfig))
  }

  let detectionController = new AbortController()
  const detectPageLanguage = () => {
    detectionController.abort()
    detectionController = new AbortController()
    void manager.detectPageLanguage(detectionController.signal).catch((error) => {
      if (!(error instanceof Error && (error.name === "AbortError" || error.name === "TranslationCancelledError"))) {
        logger.warn("页面语言检测失败", error)
      }
    })
  }

  ui = mountUI({
    config: currentConfig,
    manager,
    onConfigSave: save,
    onClearCache: async () => {
      service.cancelAll()
      await service.clearCache()
    },
  })

  const openSettings = () => {
    if (settingsTab && !settingsTab.closed) {
      settingsTab.focus?.()
      return
    }
    if (settingsOpening) return
    settingsOpening = true
    settingsChannel?.close()
    const sessionId = crypto.randomUUID()
    const channel = createSettingsChannel(sessionId, {
      detectPageLanguage: () => manager.detectPageLanguage(),
      onDetectedLanguageChange: (listener) => manager.onDetectedLanguageChange(listener),
    })
    settingsChannel = channel
    void openSettingsTab(sessionId).then((tab) => {
      settingsOpening = false
      if (settingsChannel !== channel) {
        tab.close()
        return
      }
      settingsTab = tab
      tab.onclose = () => {
        if (settingsTab === tab) settingsTab = null
        channel.close()
        if (settingsChannel === channel) settingsChannel = null
      }
    }).catch((error) => {
      settingsOpening = false
      channel.close()
      if (settingsChannel === channel) settingsChannel = null
      logger.error("打开设置标签页失败", error)
    })
  }

  const unregisterSettingsMenu = registerSettingsMenu(openSettings)
  unregisterRemoteConfigChange = onRemoteConfigChange(applyConfig)
  detectPageLanguage()
  bindCurrentShortcuts()
  const unbindUrlChange = bindUrlChange(() => {
    detectPageLanguage()
    if (!manager.isActive) return
    void manager.restart().catch((error) => logger.error("页面地址变化后重启翻译失败", error))
  })

  window.addEventListener("pagehide", () => {
    detectionController.abort()
    manager.stop()
    unbindShortcuts()
    unregisterSettingsMenu()
    unregisterRemoteConfigChange()
    settingsChannel?.close()
    unbindUrlChange()
    ui?.destroy()
    window[BOOTSTRAP_MARKER] = false
  }, { once: true })
}
