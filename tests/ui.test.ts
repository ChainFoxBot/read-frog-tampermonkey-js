import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config } from "@/config/types"
import { PageTranslationManager } from "@/runtime/page-translation"
import { TranslationService } from "@/translation/service"
import { mountUI } from "@/ui/mount"
import { SettingsTab } from "@/ui/settings"
import { CONTENT_WRAPPER_CLASS } from "@/utils/constants/dom-labels"

function createPointerEvent(
  type: string,
  values: { pointerId: number; pointerType: string; button: number; clientX: number; clientY: number },
): PointerEvent {
  const event = new Event(type, { bubbles: true, cancelable: true })
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(event, key, { configurable: true, value })
  }
  return event as PointerEvent
}

function createManager(config: Config): PageTranslationManager {
  return new PageTranslationManager(config, new TranslationService(config))
}

function createSettingsWindow(): Window & { closed: boolean } {
  const settingsDocument = document.implementation.createHTMLDocument("")
  let closed = false
  return {
    document: settingsDocument,
    get closed() {
      return closed
    },
    focus: vi.fn(),
    close: vi.fn(() => {
      closed = true
    }),
    addEventListener: vi.fn(),
  } as unknown as Window & { closed: boolean }
}

function detectionManagerMethods() {
  return {
    detectPageLanguage: vi.fn(() => Promise.resolve({ code: "eng" as const, source: "franc" as const })),
    onDetectedLanguageChange: (listener: (result: null) => void) => {
      listener(null)
      return () => undefined
    },
  }
}

function openSettings(
  config: Config,
  onConfigSave: (config: Config) => Promise<void>,
  onClearCache: () => Promise<void> = vi.fn(() => Promise.resolve()),
) {
  const settingsWindow = createSettingsWindow()
  const settings = new SettingsTab({
    config,
    onSave: onConfigSave,
    onClearCache,
    detectPageLanguage: () => Promise.resolve({ code: "eng", source: "franc" }),
    onDetectedLanguageChange: (listener) => {
      listener(null)
      return () => undefined
    },
    onClose: () => undefined,
  })
  settings.open(settingsWindow)
  const providerNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
    .find((button) => button.textContent === "翻译服务")
  providerNav?.click()
  return {
    mounted: {
      destroy: () => settings.close(),
      updateConfig: (next: Config) => settings.updateConfig(next),
    },
    settingsWindow,
  }
}

describe("floating userscript UI", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    document.body.style.userSelect = ""
    document.documentElement.querySelector("#read-frog-userscript-ui")?.remove()
  })

  it("keeps a 44px hit area while visually fading and tucking the edge capsule", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const mounted = mountUI({
      config,
      manager: createManager(config),
      onConfigSave: vi.fn(() => Promise.resolve()),
      onClearCache: vi.fn(() => Promise.resolve()),
    })
    const shadow = document.querySelector<HTMLElement>("#read-frog-userscript-ui")?.shadowRoot
    const css = shadow?.querySelector("style")?.textContent

    expect(css).toContain("width: 44px; height: 44px")
    expect(css).toContain("opacity: 0.45")
    expect(css).toContain("inset: 0 6px")
    expect(css).toContain("translateX(14px)")
    expect(css).toContain("translateX(-14px)")
    expect(css).toContain(".rf-main-button:hover")
    expect(css).toContain('.rf-float[data-dragging="true"] .rf-main-button')
    mounted.destroy()
  })

  it("drags the frog icon, snaps it to an edge, and persists the position", async () => {
    vi.stubGlobal("innerWidth", 390)
    vi.stubGlobal("innerHeight", 844)
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const mounted = mountUI({
      config,
      manager: createManager(config),
      onConfigSave,
      onClearCache: vi.fn(() => Promise.resolve()),
    })
    const shadow = document.querySelector<HTMLElement>("#read-frog-userscript-ui")?.shadowRoot
    const main = shadow?.querySelector<HTMLButtonElement>(".rf-main-button")
    const float = shadow?.querySelector<HTMLElement>(".rf-float")
    expect(main).toBeTruthy()
    expect(float).toBeTruthy()
    if (!main || !float) return

    vi.spyOn(main, "getBoundingClientRect").mockReturnValue({
      x: 346,
      y: 557,
      left: 346,
      top: 557,
      right: 390,
      bottom: 601,
      width: 44,
      height: 44,
      toJSON: () => ({}),
    })
    Object.defineProperties(main, {
      setPointerCapture: { configurable: true, value: vi.fn() },
      hasPointerCapture: { configurable: true, value: vi.fn(() => true) },
      releasePointerCapture: { configurable: true, value: vi.fn() },
    })

    main.dispatchEvent(createPointerEvent("pointerdown", {
      pointerId: 1,
      pointerType: "touch",
      button: 0,
      clientX: 368,
      clientY: 579,
    }))
    main.dispatchEvent(createPointerEvent("pointermove", {
      pointerId: 1,
      pointerType: "touch",
      button: 0,
      clientX: 70,
      clientY: 250,
    }))
    main.dispatchEvent(createPointerEvent("pointerup", {
      pointerId: 1,
      pointerType: "touch",
      button: 0,
      clientX: 70,
      clientY: 250,
    }))
    await Promise.resolve()

    expect(onConfigSave).toHaveBeenCalledOnce()
    const saved = onConfigSave.mock.calls[0]?.[0]
    expect(saved?.floatingButton.side).toBe("left")
    expect(saved?.floatingButton.position).toBeCloseTo(228 / 844, 5)
    expect(float.dataset.side).toBe("left")
    expect(float.style.top).toBe(`${(228 / 844) * 100}vh`)
    expect(float.dataset.dragging).toBeUndefined()
    mounted.destroy()
  })

  it("does not overwrite host user-select when destroyed without dragging", () => {
    document.body.style.userSelect = "text"
    const config = structuredClone(DEFAULT_CONFIG)
    const mounted = mountUI({
      config,
      manager: createManager(config),
      onConfigSave: vi.fn(() => Promise.resolve()),
      onClearCache: vi.fn(() => Promise.resolve()),
    })

    mounted.destroy()

    expect(document.body.style.userSelect).toBe("text")
  })

  it("does not open settings from an unconfigured icon click", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const open = vi.spyOn(window, "open")
    const toggle = vi.fn(() => Promise.reject(new Error("should not run")))
    const manager = {
      isActive: false,
      ...detectionManagerMethods(),
      onStateChange: (listener: (state: "idle") => void) => {
        listener("idle")
        return () => undefined
      },
      restart: vi.fn(() => Promise.resolve()),
      toggle,
    } as unknown as PageTranslationManager
    const mounted = mountUI({
      config,
      manager,
      onConfigSave: vi.fn(() => Promise.resolve()),
      onClearCache: vi.fn(() => Promise.resolve()),
    })
    const shadow = document.querySelector<HTMLElement>("#read-frog-userscript-ui")?.shadowRoot
    shadow?.querySelector<HTMLButtonElement>(".rf-main-button")?.click()

    expect(open).not.toHaveBeenCalled()
    expect(toggle).not.toHaveBeenCalled()
    expect(shadow?.querySelector(".rf-panel")).toBeNull()
    mounted.destroy()
  })

  it("blocks a silent translation when the detected page language is explicitly skipped", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const selectedProvider = config.providers.find((provider) => provider.id === config.selectedProviderId)
    if (selectedProvider) selectedProvider.apiKey = "test-key"
    config.translate.page.skipLanguages = ["eng"]
    const open = vi.spyOn(window, "open")
    const toggle = vi.fn(() => Promise.resolve())
    const detectionListeners = new Set<(
      result: { code: "eng"; source: "franc" } | null,
    ) => void>()
    let detected: { code: "eng"; source: "franc" } | null = null
    const manager = {
      isActive: false,
      onStateChange: (listener: (state: "idle") => void) => {
        listener("idle")
        return () => undefined
      },
      onDetectedLanguageChange: (listener: (result: typeof detected) => void) => {
        detectionListeners.add(listener)
        listener(detected)
        return () => detectionListeners.delete(listener)
      },
      detectPageLanguage: vi.fn(() => Promise.resolve({ code: "eng" as const, source: "franc" as const })),
      restart: vi.fn(() => Promise.resolve()),
      toggle,
    } as unknown as PageTranslationManager
    const mounted = mountUI({
      config,
      manager,
      onConfigSave: vi.fn(() => Promise.resolve()),
      onClearCache: vi.fn(() => Promise.resolve()),
    })
    const shadow = document.querySelector<HTMLElement>("#read-frog-userscript-ui")?.shadowRoot
    detected = { code: "eng", source: "franc" }
    for (const listener of detectionListeners) listener(detected)
    shadow?.querySelector<HTMLButtonElement>(".rf-main-button")?.click()

    expect(toggle).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(shadow?.querySelector(".rf-panel")).toBeNull()
    mounted.destroy()
  })

  it("configures LLM language detection and displays the detected source", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const detectionProvider = config.providers.find((provider) => provider.provider === "openrouter")
    if (detectionProvider) detectionProvider.apiKey = "test-key"
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const settingsWindow = createSettingsWindow()
    let listener: ((result: { code: "jpn"; source: "llm" } | null) => void) | undefined
    const detectPageLanguage = vi.fn(() => {
      const result = { code: "jpn" as const, source: "llm" as const }
      listener?.(result)
      return Promise.resolve(result)
    })
    const settings = new SettingsTab({
      config,
      onSave: onConfigSave,
      onClearCache: vi.fn(() => Promise.resolve()),
      onDetectedLanguageChange: (next) => {
        listener = next
        next(null)
        return () => undefined
      },
      detectPageLanguage,
      onClose: () => undefined,
    })
    settings.open(settingsWindow)
    const mode = settingsWindow.document.querySelector<HTMLSelectElement>(".rf-settings-section select:nth-of-type(1)")
    const detectionMode = [...settingsWindow.document.querySelectorAll<HTMLSelectElement>("select")]
      .find((select) => [...select.options].some((option) => option.value === "llm"))
    if (mode) void mode
    if (detectionMode) detectionMode.value = "llm"
    detectionMode?.dispatchEvent(new Event("change", { bubbles: true }))

    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(detectPageLanguage).toHaveBeenCalledOnce())
    expect(onConfigSave.mock.calls[0]?.[0].languageDetection).toMatchObject({
      mode: "llm",
      providerId: "openrouter-default",
    })
    expect(settingsWindow.document.querySelector('[data-detection-status="true"]')?.textContent)
      .toContain("日语 · LLM")
    settings.close()
  })

  it("shows all prompt token explanations without hover", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const { mounted, settingsWindow } = openSettings(config, vi.fn(() => Promise.resolve()))
    const promptsNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "提示词")
    promptsNav?.click()

    const text = settingsWindow.document.body.textContent ?? ""
    expect(settingsWindow.document.querySelectorAll(".rf-token-reference code")).toHaveLength(6)
    expect(text).toContain("需要翻译的文本内容")
    expect(text).toContain("目标语言")
    expect(text).toContain("网页标题")
    expect(text).toContain("页面元信息中的网页描述")
    expect(text).toContain("截断到前 2000 个字符")
    expect(text).toContain("需启用 AI 智能上下文")
    expect(text).toContain("System Prompt 定义模型角色与规则")
    mounted.destroy()
  })

  it("keeps a new Custom Provider as a draft until saved", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const providerNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "翻译服务")
    providerNav?.click()
    const initialCount = settingsWindow.document.querySelectorAll(".rf-provider-item").length

    const add = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "新增 Custom Provider")
    add?.click()
    expect(settingsWindow.document.querySelectorAll(".rf-provider-item")).toHaveLength(initialCount)
    expect(settingsWindow.document.querySelector('[data-draft="true"]')).toBeTruthy()
    expect(onConfigSave).not.toHaveBeenCalled()

    const discard = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "删除草稿")
    discard?.click()
    expect(settingsWindow.document.querySelectorAll(".rf-provider-item")).toHaveLength(initialCount)
    expect(onConfigSave).not.toHaveBeenCalled()

    const addAgain = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "新增 Custom Provider")
    addAgain?.click()
    const draftForm = settingsWindow.document.querySelector<HTMLFormElement>('[data-draft="true"]')
    const name = draftForm?.querySelector<HTMLInputElement>('input[name="name"]')
    const model = draftForm?.querySelector<HTMLInputElement>('input[name="model"]')
    if (name) name.value = "My Local Provider"
    if (model) model.value = "local-model"
    const save = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "保存并添加")
    save?.click()

    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledOnce())
    expect(settingsWindow.document.querySelectorAll(".rf-provider-item")).toHaveLength(initialCount + 1)
    expect(settingsWindow.document.body.textContent).toContain("My Local Provider")

    const savedName = settingsWindow.document.querySelector<HTMLInputElement>('input[name="name"]')
    if (savedName) {
      savedName.value = "Renamed Provider"
      savedName.dispatchEvent(new Event("input", { bubbles: true }))
    }
    expect(settingsWindow.document.querySelector(".rf-provider-list")?.textContent).toContain("Renamed Provider")
    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledTimes(2))
    expect(onConfigSave.mock.calls.at(-1)?.[0].providers.some(
      (provider) => provider.name === "Renamed Provider",
    )).toBe(true)
    mounted.destroy()
  })

  it("autosaves webpage behavior, skip languages, and performance settings", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const webpageNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "网页翻译")
    webpageNav?.click()
    const range = [...settingsWindow.document.querySelectorAll<HTMLSelectElement>("select")]
      .find((select) => [...select.options].some((option) => option.value === "main"))
    if (range) range.value = "main"
    range?.dispatchEvent(new Event("change", { bubbles: true }))
    const skip = settingsWindow.document.querySelector<HTMLSelectElement>('[name="skipLanguageToAdd"]')
    if (skip) skip.value = "jpn"
    skip?.dispatchEvent(new Event("change", { bubbles: true }))
    settingsWindow.document.querySelector<HTMLButtonElement>('[data-add-skip-language="true"]')?.click()
    const rate = settingsWindow.document.querySelector<HTMLInputElement>('[name="requestRate"]')
    if (rate) rate.value = "5.5"
    rate?.dispatchEvent(new Event("change", { bubbles: true }))

    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledTimes(3))
    const saved = onConfigSave.mock.calls.at(-1)?.[0]
    expect(saved?.translate.page.range).toBe("main")
    expect(saved?.translate.page.skipLanguages).toContain("jpn")
    expect(saved?.translate.requestQueueConfig.rate).toBe(5.5)

    settingsWindow.document.querySelector<HTMLButtonElement>('[data-remove-skip-language="jpn"]')?.click()
    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledTimes(4))
    expect(onConfigSave.mock.calls.at(-1)?.[0].translate.page.skipLanguages).not.toContain("jpn")
    expect(settingsWindow.document.querySelector('[data-skip-language="jpn"]')).toBeNull()
    expect(settingsWindow.document.querySelector(".rf-skip-language-empty")?.textContent)
      .toBe("尚未添加语言")
    mounted.destroy()
  })

  it("records webpage shortcuts and requires cache confirmation", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const onClearCache = vi.fn(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave, onClearCache)
    const webpageNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "网页翻译")
    webpageNav?.click()
    const record = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "录制")
    record?.click()
    settingsWindow.document.dispatchEvent(new KeyboardEvent("keydown", {
      code: "KeyK",
      key: "k",
      altKey: true,
      metaKey: true,
      bubbles: true,
      cancelable: true,
    }))
    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledOnce())
    expect(onConfigSave.mock.calls[0]?.[0].shortcut).toMatchObject({
      code: "KeyK",
      alt: true,
      meta: true,
    })

    const clear = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "清除翻译缓存")
    clear?.click()
    expect(onClearCache).not.toHaveBeenCalled()
    expect(clear?.textContent).toContain("再次点击")
    clear?.click()
    await vi.waitFor(() => expect(onClearCache).toHaveBeenCalledOnce())
    mounted.destroy()
  })

  it("keeps invalid performance values unsaved", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const webpageNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "网页翻译")
    webpageNav?.click()
    const capacity = settingsWindow.document.querySelector<HTMLInputElement>('[name="requestCapacity"]')
    if (capacity) capacity.value = "0"
    capacity?.dispatchEvent(new Event("change", { bubbles: true }))

    expect(onConfigSave).not.toHaveBeenCalled()
    expect(settingsWindow.document.querySelector(".rf-message")?.textContent).toContain("1 到 20")
    mounted.destroy()
  })

  it("previews and autosaves a valid translation Hex color", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const webpageNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "网页翻译")
    webpageNav?.click()
    const color = settingsWindow.document.querySelector<HTMLInputElement>('[name="translationTextColor"]')
    const preview = settingsWindow.document.querySelector<HTMLElement>(".rf-style-preview span span")

    if (color) color.value = "#445566"
    color?.dispatchEvent(new Event("input", { bubbles: true }))

    expect(preview?.style.getPropertyValue("--read-frog-translation-color")).toBe("#445566")
    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledOnce())
    expect(onConfigSave.mock.calls[0]?.[0].translate.translationNodeStyle.textColor).toBe("#445566")

    if (color) color.value = "#12"
    color?.dispatchEvent(new Event("input", { bubbles: true }))
    expect(color?.getAttribute("aria-invalid")).toBe("true")
    expect(onConfigSave).toHaveBeenCalledOnce()
    mounted.destroy()
  })

  it("keeps custom CSS as a validated draft until explicitly saved", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const webpageNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "网页翻译")
    webpageNav?.click()
    const custom = settingsWindow.document.querySelector<HTMLInputElement>('[name="customTranslationStyle"]')
    if (custom) custom.checked = true
    custom?.dispatchEvent(new Event("change", { bubbles: true }))
    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledOnce())

    const editor = settingsWindow.document.querySelector<HTMLTextAreaElement>('[name="customCSS"]')
    if (editor) editor.value = '[data-read-frog-custom-translation-style="custom"] { color: red; }'
    editor?.dispatchEvent(new Event("input", { bubbles: true }))
    expect(onConfigSave).toHaveBeenCalledOnce()
    expect(settingsWindow.document.querySelector('[data-css-validation="true"]')?.textContent)
      .toContain("未保存")
    const save = settingsWindow.document.querySelector<HTMLButtonElement>('[data-save-c-s-s="true"], [data-save-css="true"]')
      ?? [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
        .find((button) => button.textContent === "保存 CSS")
    save?.click()

    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledTimes(2))
    expect(onConfigSave.mock.calls[1]?.[0].translate.translationNodeStyle).toMatchObject({
      isCustom: true,
      customCSS: '[data-read-frog-custom-translation-style="custom"] { color: red; }',
    })
    mounted.destroy()
  })

  it("blocks invalid custom CSS and updates the real RTL preview", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.translate.translationNodeStyle.isCustom = true
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const webpageNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "网页翻译")
    webpageNav?.click()
    const editor = settingsWindow.document.querySelector<HTMLTextAreaElement>('[name="customCSS"]')
    if (editor) editor.value = ".translation,,, { color: red; }"
    editor?.dispatchEvent(new Event("input", { bubbles: true }))
    const save = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "保存 CSS")
    expect(save?.disabled).toBe(true)
    expect(onConfigSave).not.toHaveBeenCalled()

    const direction = [...settingsWindow.document.querySelectorAll<HTMLSelectElement>("select")]
      .find((select) => [...select.options].some((option) => option.value === "rtl"))
    if (direction) direction.value = "rtl"
    direction?.dispatchEvent(new Event("change", { bubbles: true }))
    expect(settingsWindow.document.querySelector(`.${CONTENT_WRAPPER_CLASS}`)?.getAttribute("dir")).toBe("rtl")
    mounted.destroy()
  })

  it("exports redacted config directly and requires confirmation for secret backups", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const { mounted, settingsWindow } = openSettings(config, vi.fn(() => Promise.resolve()))
    const downloads: string[] = []
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:test"),
      revokeObjectURL: vi.fn(),
    })
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download)
    })
    const dataNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "数据")
    dataNav?.click()
    const redacted = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "导出脱敏配置")
    const secrets = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "导出含密钥备份")

    redacted?.click()
    expect(downloads).toEqual(["read-frog-userscript-config.json"])
    secrets?.click()
    expect(downloads).toHaveLength(1)
    expect(secrets?.textContent).toBe("再次点击导出明文密钥")
    secrets?.click()
    expect(downloads).toEqual([
      "read-frog-userscript-config.json",
      "read-frog-userscript-config-with-secrets.json",
    ])
    expect(settingsWindow.document.body.textContent).toContain("含密钥备份会以明文保存")
    mounted.destroy()
  })

  it("autosaves valid Provider advanced settings", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.selectedProviderId = "deepseek-default"
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const deepseek = settingsWindow.document.querySelector<HTMLElement>('[data-provider-id="deepseek-default"]')
    deepseek?.click()
    const reasoning = settingsWindow.document.querySelector<HTMLSelectElement>('[name="reasoning"]')
    const temperature = settingsWindow.document.querySelector<HTMLInputElement>('[name="temperature"]')
    const options = settingsWindow.document.querySelector<HTMLTextAreaElement>('[name="providerOptions"]')
    const headers = settingsWindow.document.querySelector<HTMLTextAreaElement>('[name="headers"]')
    if (reasoning) reasoning.value = "high"
    reasoning?.dispatchEvent(new Event("change", { bubbles: true }))
    if (temperature) temperature.value = "0.35"
    temperature?.dispatchEvent(new Event("change", { bubbles: true }))
    if (options) options.value = '{"thinking":{"type":"enabled"}}'
    options?.dispatchEvent(new Event("change", { bubbles: true }))
    if (headers) headers.value = '{"X-Test":"value"}'
    headers?.dispatchEvent(new Event("change", { bubbles: true }))

    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledTimes(4))
    const provider = onConfigSave.mock.calls.at(-1)?.[0].providers.find(
      (item) => item.id === "deepseek-default",
    )
    expect(provider).toMatchObject({
      reasoning: "high",
      temperature: 0.35,
      providerOptions: { thinking: { type: "enabled" } },
      headers: { "X-Test": "value" },
    })
    mounted.destroy()
  })

  it("keeps invalid Provider JSON as an unsaved draft", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const options = settingsWindow.document.querySelector<HTMLTextAreaElement>('[name="providerOptions"]')
    if (options) options.value = "{invalid"
    options?.dispatchEvent(new Event("change", { bubbles: true }))
    await Promise.resolve()

    expect(onConfigSave).not.toHaveBeenCalled()
    expect(settingsWindow.document.querySelector(".rf-message")?.textContent).toContain("有效的 JSON")
    mounted.destroy()
  })

  it("duplicates and deletes Providers with a valid fallback", async () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onConfigSave = vi.fn<(config: Config) => Promise<void>>(() => Promise.resolve())
    const { mounted, settingsWindow } = openSettings(config, onConfigSave)
    const initialCount = config.providers.length
    const duplicate = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "复制")
    duplicate?.click()
    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledOnce())
    expect(onConfigSave.mock.calls[0]?.[0].providers).toHaveLength(initialCount + 1)

    const remove = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "删除")
    remove?.click()
    await vi.waitFor(() => expect(onConfigSave).toHaveBeenCalledTimes(2))
    const deleted = onConfigSave.mock.calls[1]?.[0]
    expect(deleted.providers).toHaveLength(initialCount)
    expect(deleted.providers.some((provider) => provider.id === deleted.selectedProviderId)).toBe(true)
    mounted.destroy()
  })

  it("toggles translation and restore directly from the frog icon", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const selectedProvider = config.providers.find((provider) => provider.id === config.selectedProviderId)
    if (selectedProvider) selectedProvider.apiKey = "test-key"
    let active = false
    let stateListener: ((state: "idle" | "active") => void) | undefined
    const toggle = vi.fn(() => {
      active = !active
      stateListener?.(active ? "active" : "idle")
      return Promise.resolve()
    })
    const manager = {
      get isActive() {
        return active
      },
      ...detectionManagerMethods(),
      onStateChange: (listener: typeof stateListener) => {
        stateListener = listener
        listener?.("idle")
        return () => undefined
      },
      restart: vi.fn(() => Promise.resolve()),
      toggle,
    } as unknown as PageTranslationManager
    const mounted = mountUI({
      config,
      manager,
      onConfigSave: vi.fn(() => Promise.resolve()),
      onClearCache: vi.fn(() => Promise.resolve()),
    })
    const shadow = document.querySelector<HTMLElement>("#read-frog-userscript-ui")?.shadowRoot
    const main = shadow?.querySelector<HTMLButtonElement>(".rf-main-button")

    main?.click()
    expect(toggle).toHaveBeenCalledOnce()
    expect(main?.getAttribute("aria-label")).toBe("还原网页")
    expect(shadow?.querySelector(".rf-panel")).toBeNull()

    main?.click()
    expect(toggle).toHaveBeenCalledTimes(2)
    expect(main?.getAttribute("aria-label")).toBe("开始翻译")
    mounted.destroy()
  })

  it("preserves settings drafts during external config synchronization", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const { mounted, settingsWindow } = openSettings(config, vi.fn(() => Promise.resolve()))
    const promptNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "提示词")
    promptNav?.click()
    const addPrompt = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent === "新增提示词")
    addPrompt?.click()
    const draftName = settingsWindow.document.querySelector<HTMLInputElement>('[name="promptName"]')
    if (draftName) draftName.value = "未保存提示词"

    mounted.updateConfig({
      ...config,
      translate: { ...config.translate, mode: "translationOnly" },
    })

    expect(settingsWindow.document.querySelector('[name="promptName"]')).toBe(draftName)
    expect(draftName?.value).toBe("未保存提示词")
    const webpageNav = [...settingsWindow.document.querySelectorAll<HTMLButtonElement>(".rf-nav-button")]
      .find((button) => button.textContent === "网页翻译")
    webpageNav?.click()
    expect(settingsWindow.document.querySelector<HTMLSelectElement>('[name="translationMode"]')?.value)
      .toBe("translationOnly")
    mounted.destroy()
  })

  it("keeps the frog icon at its configured position after config updates", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.floatingButton.position = 0.66
    const mounted = mountUI({
      config,
      manager: createManager(config),
      onConfigSave: vi.fn(() => Promise.resolve()),
      onClearCache: vi.fn(() => Promise.resolve()),
    })
    const shadow = document.querySelector<HTMLElement>("#read-frog-userscript-ui")?.shadowRoot

    expect(shadow?.querySelector<HTMLElement>(".rf-float")?.style.top).toBe("66vh")
    mounted.updateConfig({
      ...config,
      translate: { ...config.translate, mode: "translationOnly" },
    })
    expect(shadow?.querySelector<HTMLElement>(".rf-float")?.style.top).toBe("66vh")
    mounted.destroy()
  })

  it("never opens settings from the floating icon", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const open = vi.spyOn(window, "open")
    const mounted = mountUI({
      config,
      manager: createManager(config),
      onConfigSave: vi.fn(() => Promise.resolve()),
      onClearCache: vi.fn(() => Promise.resolve()),
    })
    const shadow = document.querySelector<HTMLElement>("#read-frog-userscript-ui")?.shadowRoot
    shadow?.querySelector<HTMLButtonElement>(".rf-main-button")?.click()

    expect(open).not.toHaveBeenCalled()
    expect(shadow?.querySelector(".rf-settings-app")).toBeNull()
    mounted.destroy()
  })
})
