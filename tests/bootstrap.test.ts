import { DEFAULT_CONFIG } from "@/config/defaults"

const mocks = vi.hoisted(() => ({
  sessionId: null as string | null,
  loadConfig: vi.fn(() => Promise.resolve(structuredClone(DEFAULT_CONFIG))),
  saveConfig: vi.fn(),
  openSettingsTab: vi.fn(),
  claimSettingsDocument: vi.fn(() => window),
  registerSettingsMenu: vi.fn(),
  createSettingsChannel: vi.fn(),
  mountUI: vi.fn(),
  bindShortcuts: vi.fn(),
  bindUrlChange: vi.fn(),
  loggerError: vi.fn(),
  manager: {
    isActive: false,
    updateConfig: vi.fn(),
    detectPageLanguage: vi.fn(() => Promise.resolve({ code: "eng", source: "franc" })),
    onDetectedLanguageChange: vi.fn(() => () => undefined),
    toggle: vi.fn(() => Promise.resolve()),
    restart: vi.fn(() => Promise.resolve()),
    stop: vi.fn(),
  },
}))

vi.mock("@/platform/settings-tab", () => ({
  settingsPageSessionId: () => mocks.sessionId,
  claimSettingsDocument: mocks.claimSettingsDocument,
  openSettingsTab: mocks.openSettingsTab,
}))

vi.mock("@/platform/storage", () => ({
  loadConfig: mocks.loadConfig,
  saveConfig: mocks.saveConfig,
  onRemoteConfigChange: () => () => undefined,
}))

vi.mock("@/platform/menu", () => ({
  registerSettingsMenu: mocks.registerSettingsMenu,
}))

vi.mock("@/platform/settings-channel", () => ({
  createSettingsChannel: mocks.createSettingsChannel,
}))

vi.mock("@/runtime/page-translation", () => ({
  PageTranslationManager: class {
    constructor() {
      return mocks.manager
    }
  },
}))

vi.mock("@/translation/service", () => ({
  TranslationService: class {},
}))

vi.mock("@/ui/mount", () => ({
  mountUI: mocks.mountUI,
}))

vi.mock("@/ui/settings", () => ({
  SettingsTab: class {
    open = vi.fn()
  },
}))

vi.mock("@/ui/shortcut", () => ({
  bindShortcuts: mocks.bindShortcuts,
}))

vi.mock("@/runtime/url-change", () => ({
  bindUrlChange: mocks.bindUrlChange,
}))

vi.mock("@/utils/logger", () => ({
  logger: {
    error: mocks.loggerError,
    warn: vi.fn(),
  },
}))

import { bootstrap } from "@/runtime/bootstrap"

describe("userscript bootstrap", () => {
  beforeEach(() => {
    delete window.__READ_FROG_USERSCRIPT_BOOTSTRAPPED__
    mocks.sessionId = null
    mocks.loadConfig.mockReset().mockResolvedValue(structuredClone(DEFAULT_CONFIG))
    mocks.openSettingsTab.mockReset()
    mocks.claimSettingsDocument.mockReset().mockReturnValue(window)
    mocks.registerSettingsMenu.mockReset().mockReturnValue(() => undefined)
    mocks.createSettingsChannel.mockReset().mockReturnValue({
      detectPageLanguage: vi.fn(),
      onDetectedLanguageChange: vi.fn(() => () => undefined),
      close: vi.fn(),
    })
    mocks.mountUI.mockReset().mockReturnValue({
      updateConfig: vi.fn(),
      destroy: vi.fn(),
    })
    mocks.bindShortcuts.mockReset().mockReturnValue(() => undefined)
    mocks.bindUrlChange.mockReset().mockReturnValue(() => undefined)
    mocks.loggerError.mockReset()
    mocks.manager.detectPageLanguage.mockClear()
    document.documentElement.replaceChildren(document.createElement("head"), document.createElement("body"))
  })

  it("waits for DOMContentLoaded before bootstrapping a normal page", async () => {
    document.body.remove()

    const result = bootstrap()
    await Promise.resolve()
    expect(mocks.loadConfig).not.toHaveBeenCalled()

    document.documentElement.append(document.createElement("body"))
    document.dispatchEvent(new Event("DOMContentLoaded"))
    await result

    expect(mocks.loadConfig).toHaveBeenCalledOnce()
    expect(mocks.mountUI).toHaveBeenCalledOnce()
  })

  it("opens only one settings tab while GM.openInTab is pending", async () => {
    let menuAction: (() => void) | undefined
    mocks.registerSettingsMenu.mockImplementation((action: () => void) => {
      menuAction = action
      return () => undefined
    })
    let resolveTab: ((tab: { closed: boolean; close: () => void; onclose?: () => void }) => void) | undefined
    mocks.openSettingsTab.mockReturnValue(new Promise((resolve) => {
      resolveTab = resolve
    }))

    await bootstrap()
    menuAction?.()
    menuAction?.()

    expect(mocks.openSettingsTab).toHaveBeenCalledOnce()
    resolveTab?.({ closed: false, close: vi.fn() })
    await Promise.resolve()
  })

  it("renders a visible error when settings initialization fails", async () => {
    mocks.sessionId = "123e4567-e89b-12d3-a456-426614174000"
    mocks.loadConfig.mockRejectedValue(new Error("storage unavailable"))

    await bootstrap()

    expect(document.body.textContent).toContain("Read Frog 设置加载失败")
    expect(mocks.loggerError).toHaveBeenCalledWith(
      "初始化设置页面失败",
      expect.any(Error),
    )
  })
})
