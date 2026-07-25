import { isProviderConfigured, isSelectedProviderConfigured } from "@/config/providers"
import {
  AI_SDK_REASONING_VALUES,
  TRANSLATION_NODE_STYLE_PRESETS,
  type Config,
  type LLMProviderConfig,
  type OpenAICompatibleProviderConfig,
  type ProviderConfig,
  type ProviderExtraBodyValue,
  type TranslatePromptConfig,
  type TranslationNodeStyleConfig,
} from "@/config/types"
import { createExportedConfig, normalizeConfig, parseExportedConfig } from "@/config/validate"
import { downloadText, readTextFile } from "@/platform/download"
import { fetchProviderModels, testProviderConnection } from "@/providers/connection"
import {
  LANG_CODE_ISO6391_OPTIONS,
  LANG_CODE_TO_ZH_NAME,
} from "@read-frog/definitions"
import { LANGUAGE_LABELS } from "@/providers/languages"
import { getRecommendedProviderOptions, PROVIDER_MODEL_PRESETS } from "@/providers/options"
import {
  DEFAULT_TRANSLATE_PROMPT,
  DEFAULT_TRANSLATE_SYSTEM_PROMPT,
  PROMPT_TOKENS,
} from "@/providers/prompts"
import { parsePrompts, serializePrompts } from "@/providers/prompt-files"
import { SETTINGS_PAGE_STYLES } from "@/ui/settings-styles"
import { formatShortcut, shortcutFromKeyboardEvent } from "@/ui/shortcut"
import { validateCustomCSS } from "@/translation/custom-css"
import type { LanguageDetectionResult } from "@/translation/language-detection"
import { languageSkipConflictMessage } from "@/translation/language-skip-conflict"
import { CONTENT_WRAPPER_CLASS, BLOCK_CONTENT_CLASS } from "@/utils/constants/dom-labels"
import { decorateTranslationNode } from "@/utils/host/translate/ui/decorate-translation"

interface SettingsOptions {
  config: Config
  onSave: (config: Config) => Promise<void>
  onClearCache: () => Promise<void>
  detectPageLanguage: () => Promise<LanguageDetectionResult>
  onDetectedLanguageChange: (
    listener: (result: LanguageDetectionResult | null) => void,
  ) => () => void
  onClose: () => void
}

type SettingsSection = "general" | "providers" | "webpage" | "prompts" | "data"

const PROMPT_TOKEN_DESCRIPTIONS: Record<(typeof PROMPT_TOKENS)[number], string> = {
  input: "需要翻译的文本内容",
  targetLanguage: "目标语言",
  webTitle: "网页标题",
  webDescription: "页面元信息中的网页描述",
  webContent: "网页正文内容（截断到前 2000 个字符）",
  webSummary: "网页摘要（需启用 AI 智能上下文）",
}

const STYLE_LABELS: Record<TranslationNodeStyleConfig["preset"], string> = {
  default: "默认",
  blur: "模糊（悬停显示）",
  blockquote: "引用块",
  weakened: "弱化",
  dashedLine: "虚线下划线",
  border: "边框",
  textColor: "文字颜色",
  background: "背景色",
}

const PROVIDER_LABELS: Record<ProviderConfig["provider"], string> = {
  "openai-compatible": "Custom Provider",
  openrouter: "OpenRouter",
  openai: "OpenAI",
  deepseek: "DeepSeek",
  xai: "xAI",
  deepl: "DeepL",
}

function isLLMProvider(provider: ProviderConfig): provider is LLMProviderConfig {
  return provider.provider !== "deepl"
}

function hasExtraBody(
  provider: ProviderConfig,
): provider is Extract<ProviderConfig, { provider: "openai-compatible" | "openrouter" }> {
  return provider.provider === "openai-compatible" || provider.provider === "openrouter"
}

function uniqueCustomName(config: Config): string {
  const names = new Set(config.providers.map((provider) => provider.name))
  let name = "Custom Provider"
  let suffix = 2
  while (names.has(name)) name = `Custom Provider ${suffix++}`
  return name
}

function parseJSONObject(value: string, label: string): Record<string, ProviderExtraBodyValue> {
  let parsed: unknown
  try {
    parsed = JSON.parse(value || "{}")
  } catch {
    throw new Error(`${label}必须是有效的 JSON`)
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label}必须是 JSON object`)
  }
  return parsed as Record<string, ProviderExtraBodyValue>
}

function parseExtraBody(value: string): Record<string, ProviderExtraBodyValue> {
  const parsed = parseJSONObject(value, "额外请求 Body")
  const id = "validate-extra-body"
  const normalized = normalizeConfig({
    schemaVersion: 4,
    providers: [{
      id,
      name: "Custom Provider",
      enabled: true,
      provider: "openai-compatible",
      apiKey: "",
      baseURL: "https://api.example.com/v1",
      model: "model",
      isCustomModel: true,
      extraBody: parsed,
    }],
    selectedProviderId: id,
  }).providers.find((provider) => provider.id === id)
  return normalized?.provider === "openai-compatible" ? normalized.extraBody : {}
}

function parseOptionalProviderOptions(value: string): Record<string, ProviderExtraBodyValue> | undefined {
  return value.trim() ? parseJSONObject(value, "Provider Options") : undefined
}

function parseOptionalTemperature(value: string): number | undefined {
  if (!value.trim()) return undefined
  const temperature = Number(value)
  if (!Number.isFinite(temperature) || temperature < 0) {
    throw new Error("Temperature 必须是大于或等于 0 的数字")
  }
  return temperature
}

function parseOptionalHeaders(value: string): Record<string, string> | undefined {
  if (!value.trim()) return undefined
  const parsed = parseJSONObject(value, "自定义 Headers")
  const headers: Record<string, string> = {}
  for (const [key, item] of Object.entries(parsed)) {
    if (typeof item !== "string") throw new Error("自定义 Headers 的值必须都是字符串")
    headers[key] = item
  }
  return headers
}

function withoutOptionalAdvancedSettings<T extends LLMProviderConfig>(provider: T): T {
  const result = { ...provider }
  delete result.temperature
  delete result.providerOptions
  delete result.headers
  return result
}

function uniqueProviderName(config: Config, base: string): string {
  const names = new Set(config.providers.map((provider) => provider.name))
  let name = `${base} 副本`
  let suffix = 2
  while (names.has(name)) name = `${base} 副本 ${suffix++}`
  return name
}

function createCustomProviderDraft(config: Config): OpenAICompatibleProviderConfig {
  return {
    id: crypto.randomUUID(),
    name: uniqueCustomName(config),
    enabled: true,
    provider: "openai-compatible",
    apiKey: "",
    baseURL: "https://api.example.com/v1",
    model: "",
    isCustomModel: true,
    extraBody: {},
  }
}

function createPromptDraft(): TranslatePromptConfig {
  return {
    id: crypto.randomUUID(),
    name: "",
    systemPrompt: DEFAULT_TRANSLATE_SYSTEM_PROMPT,
    prompt: DEFAULT_TRANSLATE_PROMPT,
  }
}

export class SettingsTab {
  private tab: Window | null = null
  private config: Config
  private section: SettingsSection = "general"
  private editedProviderId: string
  private providerDraft: OpenAICompatibleProviderConfig | null = null
  private promptDraft: TranslatePromptConfig | null = null
  private editingPromptId: string | null = null
  private message: HTMLParagraphElement | null = null
  private saveChain: Promise<void> = Promise.resolve()
  private detectedLanguage: LanguageDetectionResult | null = null
  private unsubscribeDetection: (() => void) | null = null
  private customCSSDraft: string

  constructor(private readonly options: SettingsOptions) {
    this.config = structuredClone(options.config)
    this.editedProviderId = this.config.selectedProviderId
    this.customCSSDraft = this.config.translate.translationNodeStyle.customCSS ?? ""
    this.unsubscribeDetection = options.onDetectedLanguageChange((result) => {
      this.detectedLanguage = result
      this.refreshDetectedLanguageStatus()
    })
  }

  get isOpen(): boolean {
    return this.tab !== null && !this.tab.closed
  }

  updateConfig(config: Config): void {
    if (JSON.stringify(config) === JSON.stringify(this.config)) return
    const persistedCustomCSS = this.config.translate.translationNodeStyle.customCSS ?? ""
    const hasUnsavedCustomCSS = this.customCSSDraft !== persistedCustomCSS
    this.config = structuredClone(config)
    if (!hasUnsavedCustomCSS) {
      this.customCSSDraft = this.config.translate.translationNodeStyle.customCSS ?? ""
    }
    if (!this.config.providers.some((provider) => provider.id === this.editedProviderId)) {
      this.editedProviderId = this.config.selectedProviderId
    }
    if (
      this.editingPromptId &&
      !this.config.translate.customPromptsConfig.patterns.some((prompt) => prompt.id === this.editingPromptId)
    ) {
      this.editingPromptId = null
    }
    const doc = this.tab?.document
    if (!doc || this.tab?.closed) return
    const source = doc.querySelector<HTMLSelectElement>('[name="sourceLanguage"]')
    if (source) source.value = this.config.language.sourceCode
    const target = doc.querySelector<HTMLSelectElement>('[name="targetLanguage"]')
    if (target) target.value = this.config.language.targetCode
    const mode = doc.querySelector<HTMLSelectElement>('[name="translationMode"]')
    if (mode) mode.value = this.config.translate.mode
    for (const radio of doc.querySelectorAll<HTMLInputElement>('[name="selectedProvider"]')) {
      radio.checked = radio.value === this.config.selectedProviderId
    }
    for (const item of doc.querySelectorAll<HTMLElement>('[data-provider-id]')) {
      item.dataset.active = String(!this.providerDraft && item.dataset.providerId === this.editedProviderId)
    }
  }

  open(tab: Window): boolean {
    if (this.isOpen) return true
    this.tab = tab
    tab.addEventListener("pagehide", () => {
      this.tab = null
      this.unsubscribeDetection?.()
      this.unsubscribeDetection = null
      this.options.onClose()
    }, { once: true })
    this.render()
    return true
  }

  close(): void {
    const tab = this.tab
    this.tab = null
    this.unsubscribeDetection?.()
    this.unsubscribeDetection = null
    if (tab && !tab.closed) tab.close()
  }

  private render(): void {
    const tab = this.tab
    if (!tab || tab.closed) return
    const doc = tab.document
    doc.documentElement.lang = "zh-CN"
    doc.head.replaceChildren()
    doc.body.replaceChildren()
    doc.title = "Read Frog 设置"

    const meta = doc.createElement("meta")
    meta.name = "viewport"
    meta.content = "width=device-width, initial-scale=1, viewport-fit=cover"
    const style = doc.createElement("style")
    style.textContent = SETTINGS_PAGE_STYLES
    doc.head.append(meta, style)

    const app = doc.createElement("div")
    app.className = "rf-settings-app"
    app.append(this.sidebar(doc), this.content(doc))
    doc.body.append(app)
  }

  private sidebar(doc: Document): HTMLElement {
    const aside = doc.createElement("aside")
    aside.className = "rf-sidebar"
    const brand = doc.createElement("div")
    brand.className = "rf-brand"
    brand.textContent = "Read Frog"
    const nav = doc.createElement("nav")
    nav.setAttribute("aria-label", "设置导航")
    const items: Array<[SettingsSection, string]> = [
      ["general", "通用"],
      ["providers", "翻译服务"],
      ["webpage", "网页翻译"],
      ["prompts", "提示词"],
      ["data", "数据"],
    ]
    for (const [section, label] of items) {
      const button = doc.createElement("button")
      button.type = "button"
      button.className = "rf-nav-button"
      button.dataset.active = String(this.section === section)
      button.textContent = label
      button.addEventListener("click", () => {
        this.section = section
        this.render()
      })
      nav.append(button)
    }
    aside.append(brand, nav)
    return aside
  }

  private content(doc: Document): HTMLElement {
    const main = doc.createElement("main")
    main.className = "rf-page"
    const header = doc.createElement("header")
    header.className = "rf-page-header"
    const heading = doc.createElement("h1")
    const titles: Record<SettingsSection, string> = {
      general: "通用",
      providers: "翻译服务",
      webpage: "网页翻译",
      prompts: "网页翻译提示词",
      data: "数据",
    }
    heading.textContent = titles[this.section]
    this.message = doc.createElement("p")
    this.message.className = "rf-message"
    this.message.hidden = true
    header.append(heading, this.message)
    main.append(header)

    if (this.section === "general") main.append(this.generalPage(doc))
    else if (this.section === "providers") main.append(this.providersPage(doc))
    else if (this.section === "webpage") main.append(this.webpagePage(doc))
    else if (this.section === "prompts") main.append(this.promptsPage(doc))
    else main.append(this.dataPage(doc))
    return main
  }

  private generalPage(doc: Document): HTMLElement {
    const page = doc.createElement("div")
    page.className = "rf-form-page"
    const source = this.selectField(doc, "源语言", this.config.language.sourceCode, [
      ["auto", "自动检测"],
      ...Object.entries(LANGUAGE_LABELS),
    ])
    source.name = "sourceLanguage"
    source.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        language: { ...this.config.language, sourceCode: source.value as Config["language"]["sourceCode"] },
      })
    })
    const target = this.selectField(doc, "目标语言", this.config.language.targetCode, Object.entries(LANGUAGE_LABELS))
    target.name = "targetLanguage"
    target.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        language: { ...this.config.language, targetCode: target.value as Config["language"]["targetCode"] },
      })
    })
    const status = doc.createElement("div")
    status.className = "rf-detection-status"
    status.dataset.detectionStatus = "true"
    const redetect = this.commandButton(doc, "重新检测")
    redetect.addEventListener("click", () => void this.detectPageLanguage(redetect))
    const detectionMode = this.selectField(doc, "语言检测方式", this.config.languageDetection.mode, [
      ["basic", "基础检测（本地）"],
      ["llm", "LLM 检测"],
    ])
    const llmProviders = this.config.providers.filter((provider) => (
      provider.provider !== "deepl" && isProviderConfigured(provider)
    ))
    if (llmProviders.length === 0) detectionMode.querySelector('[value="llm"]')?.setAttribute("disabled", "")
    detectionMode.addEventListener("change", () => {
      const mode = detectionMode.value as Config["languageDetection"]["mode"]
      const providerId = mode === "llm"
        ? (this.config.languageDetection.providerId ?? llmProviders[0]?.id ?? null)
        : null
      void this.commit({ ...this.config, languageDetection: { mode, providerId } })
        .then(() => this.options.detectPageLanguage())
        .catch((error) => this.showMessage(error, true))
    })
    const detectionProvider = this.selectField(
      doc,
      "LLM 检测 Provider",
      this.config.languageDetection.providerId ?? llmProviders[0]?.id ?? "",
      llmProviders.map((provider) => [provider.id, provider.name]),
    )
    detectionProvider.disabled = this.config.languageDetection.mode !== "llm" || llmProviders.length === 0
    detectionProvider.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        languageDetection: { mode: "llm", providerId: detectionProvider.value },
      }).then(() => this.options.detectPageLanguage()).catch((error) => this.showMessage(error, true))
    })
    page.append(
      this.sectionBlock(doc, "语言", [source.closest("label") as HTMLElement, target.closest("label") as HTMLElement]),
      this.sectionBlock(doc, "当前页面语言", [
        status,
        redetect,
        detectionMode.closest("label") as HTMLElement,
        detectionProvider.closest("label") as HTMLElement,
      ]),
    )
    this.updateDetectedLanguageStatus(status)
    return page
  }

  private refreshDetectedLanguageStatus(): void {
    const status = this.tab?.document.querySelector<HTMLElement>('[data-detection-status="true"]')
    if (status) this.updateDetectedLanguageStatus(status)
  }

  private updateDetectedLanguageStatus(status: HTMLElement): void {
    const result = this.detectedLanguage
    if (!result) {
      status.textContent = "检测中..."
      return
    }
    const label = result.code === "und" ? "未知语言" : (LANG_CODE_TO_ZH_NAME[result.code] ?? result.code)
    const sourceLabels: Record<LanguageDetectionResult["source"], string> = {
      metadata: "页面元数据",
      llm: "LLM",
      franc: "本地检测",
      fallback: "未识别",
    }
    const conflict = languageSkipConflictMessage(this.config, result)
    status.textContent = conflict
      ? `${label} · ${sourceLabels[result.source]}。${conflict}`
      : `${label} · ${sourceLabels[result.source]}`
    status.dataset.warning = String(Boolean(conflict))
  }

  private async detectPageLanguage(button: HTMLButtonElement): Promise<void> {
    const originalText = button.textContent
    button.disabled = true
    button.textContent = "检测中..."
    try {
      await this.options.detectPageLanguage()
    } catch (error) {
      this.showMessage(error, true)
    } finally {
      button.disabled = false
      button.textContent = originalText
    }
  }

  private webpagePage(doc: Document): HTMLElement {
    const page = doc.createElement("div")
    page.className = "rf-form-page rf-webpage-page"

    const mode = this.selectField(doc, "显示模式", this.config.translate.mode, [
      ["bilingual", "双语"],
      ["translationOnly", "仅译文"],
    ])
    mode.name = "translationMode"
    mode.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        translate: { ...this.config.translate, mode: mode.value as Config["translate"]["mode"] },
      })
    })
    const range = this.selectField(doc, "翻译范围", this.config.translate.page.range, [
      ["all", "全部内容"],
      ["main", "主要内容"],
    ])
    range.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          page: { ...this.config.translate.page, range: range.value as "main" | "all" },
        },
      })
    })
    const titleTranslation = this.toggleField(
      doc,
      "翻译文档标题",
      "页面翻译启用时翻译浏览器标签标题，停止时恢复。",
      this.config.translate.page.translateDocumentTitle,
    )
    titleTranslation.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          page: { ...this.config.translate.page, translateDocumentTitle: titleTranslation.checked },
        },
      })
    })
    const pageShortcut = this.shortcutField(doc, "页面翻译快捷键", this.config.shortcut, (shortcut) => {
      void this.commit({ ...this.config, shortcut })
    })
    const modeShortcut = this.shortcutField(doc, "显示模式快捷键", this.config.modeShortcut, (shortcut) => {
      void this.commit({ ...this.config, modeShortcut: shortcut })
    })
    page.append(this.sectionBlock(doc, "行为", [
      mode.closest("label") as HTMLElement,
      range.closest("label") as HTMLElement,
      titleTranslation.closest("label") as HTMLElement,
      pageShortcut,
      modeShortcut,
    ]))

    const targetSkip = this.toggleField(
      doc,
      "跳过目标语言内容",
      "对较长段落使用本地检测，不发送额外 LLM 请求。",
      this.config.translate.page.enableTargetLanguageSkip,
    )
    targetSkip.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          page: { ...this.config.translate.page, enableTargetLanguageSkip: targetSkip.checked },
        },
      })
    })
    const skipLanguages = doc.createElement("div")
    skipLanguages.className = "rf-field"
    const skipLabel = doc.createElement("span")
    skipLabel.textContent = "额外跳过语言"
    const skipControls = doc.createElement("div")
    skipControls.className = "rf-skip-language-controls"
    const skipSelect = doc.createElement("select")
    skipSelect.name = "skipLanguageToAdd"
    skipSelect.setAttribute("aria-label", "添加额外跳过语言")
    const placeholder = doc.createElement("option")
    placeholder.value = ""
    placeholder.textContent = "选择要跳过的语言"
    skipSelect.append(placeholder)
    for (const [code, label] of Object.entries(LANG_CODE_TO_ZH_NAME)) {
      const option = doc.createElement("option")
      option.value = code
      option.textContent = `${label} (${code})`
      skipSelect.append(option)
    }
    const addSkipLanguage = this.commandButton(doc, "添加")
    addSkipLanguage.dataset.addSkipLanguage = "true"
    addSkipLanguage.disabled = true
    const skipList = doc.createElement("div")
    skipList.className = "rf-skip-language-list"
    skipList.setAttribute("role", "list")
    skipList.setAttribute("aria-label", "已跳过语言")
    const refreshAddButton = () => {
      addSkipLanguage.disabled = !skipSelect.value || this.config.translate.page.skipLanguages.includes(
        skipSelect.value as Config["translate"]["page"]["skipLanguages"][number],
      )
    }
    const updateSkipLanguages = (
      selected: Config["translate"]["page"]["skipLanguages"],
    ) => {
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          page: { ...this.config.translate.page, skipLanguages: selected },
        },
      })
      renderSkipLanguages()
      this.refreshDetectedLanguageStatus()
      refreshAddButton()
    }
    const renderSkipLanguages = () => {
      skipList.replaceChildren()
      if (this.config.translate.page.skipLanguages.length === 0) {
        const empty = doc.createElement("p")
        empty.className = "rf-skip-language-empty"
        empty.textContent = "尚未添加语言"
        skipList.append(empty)
        return
      }
      for (const code of this.config.translate.page.skipLanguages) {
        const item = doc.createElement("div")
        item.className = "rf-skip-language-item"
        item.dataset.skipLanguage = code
        item.setAttribute("role", "listitem")
        const name = doc.createElement("span")
        name.textContent = LANG_CODE_TO_ZH_NAME[code] ?? code
        const isoCode = doc.createElement("code")
        isoCode.textContent = code
        const remove = this.commandButton(doc, "删除", "danger")
        remove.dataset.removeSkipLanguage = code
        remove.setAttribute("aria-label", `删除${name.textContent}`)
        remove.title = `删除${name.textContent}`
        remove.addEventListener("click", () => {
          updateSkipLanguages(this.config.translate.page.skipLanguages.filter(
            (selectedCode) => selectedCode !== code,
          ))
        })
        item.append(name, isoCode, remove)
        skipList.append(item)
      }
    }
    skipSelect.addEventListener("change", refreshAddButton)
    addSkipLanguage.addEventListener("click", () => {
      if (!skipSelect.value || addSkipLanguage.disabled) return
      const code = skipSelect.value as Config["translate"]["page"]["skipLanguages"][number]
      updateSkipLanguages([...this.config.translate.page.skipLanguages, code])
      skipSelect.value = ""
      refreshAddButton()
    })
    const skipHint = doc.createElement("small")
    skipHint.textContent = "从语言菜单逐项添加；段落检测始终在本地完成。"
    skipControls.append(skipSelect, addSkipLanguage)
    skipLanguages.append(skipLabel, skipControls, skipList, skipHint)
    renderSkipLanguages()
    page.append(this.sectionBlock(doc, "语言过滤", [
      targetSkip.closest("label") as HTMLElement,
      skipLanguages,
    ]))

    const styleConfig = this.config.translate.translationNodeStyle
    const preset = this.selectField(
      doc,
      "预设样式",
      styleConfig.preset,
      TRANSLATION_NODE_STYLE_PRESETS.map((value) => [value, STYLE_LABELS[value]]),
    )
    preset.name = "translationStylePreset"
    preset.disabled = styleConfig.isCustom
    preset.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          translationNodeStyle: {
            ...this.config.translate.translationNodeStyle,
            preset: preset.value as TranslationNodeStyleConfig["preset"],
          },
        },
      }, true)
    })
    let textColorDraft = styleConfig.textColor
    const textColor = this.inputField(
      doc,
      "译文颜色",
      "translationTextColor",
      textColorDraft,
      "text",
    )
    textColor.placeholder = "#272a36"
    textColor.maxLength = 7
    textColor.spellcheck = false
    const colorHint = doc.createElement("small")
    colorHint.className = "rf-color-validation"
    colorHint.textContent = "输入完整的 6 位 Hex 颜色，例如 #272a36。"
    textColor.closest("label")?.append(colorHint)
    const custom = this.toggleField(
      doc,
      "使用自定义 CSS",
      "仅应用到页面中的 Read Frog 翻译节点。",
      styleConfig.isCustom,
    )
    custom.name = "customTranslationStyle"
    custom.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          translationNodeStyle: {
            ...this.config.translate.translationNodeStyle,
            isCustom: custom.checked,
          },
        },
      }, true)
    })

    const controls: HTMLElement[] = [
      custom.closest("label") as HTMLElement,
      preset.closest("label") as HTMLElement,
      textColor.closest("label") as HTMLElement,
    ]
    const editor = this.textareaField(
      doc,
      "自定义 CSS",
      "customCSS",
      this.customCSSDraft,
      "最大 8 KB。使用 [data-read-frog-custom-translation-style=\"custom\"] 定位翻译节点。",
    )
    editor.classList.add("rf-css-editor")
    const validation = doc.createElement("p")
    validation.className = "rf-css-validation"
    validation.dataset.cssValidation = "true"
    const saveCSS = this.commandButton(doc, "保存 CSS", "primary")
    saveCSS.dataset.saveCSS = "true"
    const editorActions = doc.createElement("div")
    editorActions.className = "rf-css-editor-actions"
    editorActions.append(validation, saveCSS)
    if (styleConfig.isCustom) {
      controls.push(editor.closest("label") as HTMLElement, editorActions)
    }

    const previewLanguage = this.selectField(
      doc,
      "预览语言",
      "zh",
      LANG_CODE_ISO6391_OPTIONS.map((value) => [value, value]),
    )
    const previewDirection = this.selectField(doc, "文字方向", "ltr", [
      ["ltr", "ltr（从左到右）"],
      ["rtl", "rtl（从右到左）"],
    ])
    const previewText = this.textareaField(
      doc,
      "预览译文",
      "stylePreviewText",
      "神谷先生不是在对抗世界，而是在对抗可能让世界为之侧目的事物。",
      "",
    )
    previewText.closest("label")?.classList.add("rf-compact-textarea")
    const preview = doc.createElement("div")
    preview.className = "rf-style-preview"
    const wrapper = doc.createElement("span")
    wrapper.className = CONTENT_WRAPPER_CLASS
    const translated = doc.createElement("span")
    translated.className = BLOCK_CONTENT_CLASS
    translated.textContent = previewText.value
    wrapper.append(translated)
    preview.append(wrapper)

    const refreshPreview = () => {
      wrapper.lang = previewLanguage.value
      wrapper.dir = previewDirection.value
      translated.textContent = previewText.value
      const baseDraftStyle = {
        ...this.config.translate.translationNodeStyle,
        textColor: /^#[0-9a-fA-F]{6}$/.test(textColorDraft)
          ? textColorDraft
          : this.config.translate.translationNodeStyle.textColor,
      }
      const result = validateCustomCSS(this.customCSSDraft)
      const draftStyle = baseDraftStyle.isCustom
        ? {
            ...baseDraftStyle,
            customCSS: result.valid
              ? this.customCSSDraft
              : this.config.translate.translationNodeStyle.customCSS,
          }
        : baseDraftStyle
      void decorateTranslationNode(translated, draftStyle)
      const changed = this.customCSSDraft !== (this.config.translate.translationNodeStyle.customCSS ?? "")
      validation.dataset.error = String(!result.valid)
      validation.textContent = result.valid
        ? (changed ? "CSS 有未保存更改" : "CSS 已保存")
        : result.error ?? "CSS 无效"
      saveCSS.disabled = !result.valid || !changed
    }
    textColor.addEventListener("input", () => {
      textColorDraft = textColor.value.trim()
      const valid = /^#[0-9a-fA-F]{6}$/.test(textColorDraft)
      textColor.setAttribute("aria-invalid", String(!valid))
      colorHint.dataset.error = String(!valid)
      colorHint.textContent = valid
        ? "颜色有效，已自动保存。"
        : "请输入完整的 6 位 Hex 颜色，例如 #272a36。"
      refreshPreview()
      if (!valid || textColorDraft.toLowerCase() === this.config.translate.translationNodeStyle.textColor) {
        return
      }
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          translationNodeStyle: {
            ...this.config.translate.translationNodeStyle,
            textColor: textColorDraft,
          },
        },
      })
    })
    editor.addEventListener("input", () => {
      this.customCSSDraft = editor.value
      refreshPreview()
    })
    saveCSS.addEventListener("click", () => {
      const result = validateCustomCSS(this.customCSSDraft)
      if (!result.valid) {
        this.showMessage(result.error ?? "CSS 无效", true)
        return
      }
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          translationNodeStyle: {
            ...this.config.translate.translationNodeStyle,
            customCSS: this.customCSSDraft || null,
          },
        },
      }).then(refreshPreview)
    })
    previewLanguage.addEventListener("change", refreshPreview)
    previewDirection.addEventListener("change", refreshPreview)
    previewText.addEventListener("input", refreshPreview)
    refreshPreview()

    page.append(
      this.sectionBlock(doc, "输出样式", controls),
      this.sectionBlock(doc, "样式预览", [
        previewLanguage.closest("label") as HTMLElement,
        previewDirection.closest("label") as HTMLElement,
        previewText.closest("label") as HTMLElement,
        preview,
      ]),
    )

    const performance = doc.createElement("details")
    performance.className = "rf-settings-disclosure"
    const performanceSummary = doc.createElement("summary")
    performanceSummary.textContent = "性能与过滤"
    const performanceBody = doc.createElement("div")
    performanceBody.className = "rf-disclosure-body"
    const numberSetting = (
      label: string,
      name: string,
      value: number,
      min: number,
      max: number,
      step: string,
      update: (value: number) => Config,
    ) => {
      const input = this.inputField(doc, label, name, String(value), "number")
      input.min = String(min)
      input.max = String(max)
      input.step = step
      input.addEventListener("change", () => {
        const next = Number(input.value)
        if (!Number.isFinite(next) || next < min || next > max) {
          this.showMessage(`${label} 必须在 ${min} 到 ${max} 之间`, true)
          return
        }
        void this.commit(update(next))
      })
      performanceBody.append(input.closest("label") as HTMLElement)
    }
    numberSetting("每秒速率", "requestRate", this.config.translate.requestQueueConfig.rate, 0.01, 100, "any", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, requestQueueConfig: { ...this.config.translate.requestQueueConfig, rate: value } },
    }))
    numberSetting("并发容量", "requestCapacity", this.config.translate.requestQueueConfig.capacity, 1, 20, "1", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, requestQueueConfig: { ...this.config.translate.requestQueueConfig, capacity: value } },
    }))
    numberSetting("批量最大字符", "batchCharacters", this.config.translate.batchQueueConfig.maxCharactersPerBatch, 1, 100000, "1", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, batchQueueConfig: { ...this.config.translate.batchQueueConfig, maxCharactersPerBatch: value } },
    }))
    numberSetting("批量最大项目", "batchItems", this.config.translate.batchQueueConfig.maxItemsPerBatch, 1, 100, "1", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, batchQueueConfig: { ...this.config.translate.batchQueueConfig, maxItemsPerBatch: value } },
    }))
    numberSetting("预加载距离 (px)", "preloadMargin", this.config.translate.page.preload.margin, 0, 10000, "1", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, page: { ...this.config.translate.page, preload: { ...this.config.translate.page.preload, margin: value } } },
    }))
    numberSetting("预加载阈值", "preloadThreshold", this.config.translate.page.preload.threshold, 0, 1, "0.05", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, page: { ...this.config.translate.page, preload: { ...this.config.translate.page.preload, threshold: value } } },
    }))
    numberSetting("最少字符", "minCharacters", this.config.translate.page.minCharactersPerNode, 0, 1000, "1", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, page: { ...this.config.translate.page, minCharactersPerNode: value } },
    }))
    numberSetting("最少词数", "minWords", this.config.translate.page.minWordsPerNode, 0, 100, "1", (value) => ({
      ...this.config,
      translate: { ...this.config.translate, page: { ...this.config.translate.page, minWordsPerNode: value } },
    }))
    performance.append(performanceSummary, performanceBody)

    const clearCache = this.commandButton(doc, "清除翻译缓存", "danger")
    clearCache.addEventListener("click", () => void this.clearCacheWithConfirmation(clearCache))
    page.append(
      this.sectionBlock(doc, "高级设置", [performance]),
      this.sectionBlock(doc, "缓存", [clearCache]),
    )
    return page
  }

  private providersPage(doc: Document): HTMLElement {
    const wrapper = doc.createElement("div")
    wrapper.className = "rf-provider-page"
    const toolbar = doc.createElement("div")
    toolbar.className = "rf-page-toolbar"
    const add = this.commandButton(doc, "新增 Custom Provider", "primary")
    add.addEventListener("click", () => {
      this.providerDraft = createCustomProviderDraft(this.config)
      this.render()
    })
    toolbar.append(add)

    const layout = doc.createElement("div")
    layout.className = "rf-provider-layout"
    const list = doc.createElement("div")
    list.className = "rf-provider-list"
    list.setAttribute("aria-label", "翻译服务列表")
    for (const provider of this.config.providers) {
      const button = doc.createElement("button")
      button.type = "button"
      button.className = "rf-provider-item"
      button.dataset.providerId = provider.id
      button.dataset.active = String(!this.providerDraft && provider.id === this.editedProviderId)
      const name = doc.createElement("span")
      name.textContent = provider.name
      const type = doc.createElement("small")
      type.textContent = PROVIDER_LABELS[provider.provider]
      button.append(name, type)
      button.addEventListener("click", () => {
        this.providerDraft = null
        this.editedProviderId = provider.id
        this.render()
      })
      list.append(button)
    }
    layout.append(list)
    if (this.providerDraft) layout.append(this.providerDraftForm(doc, this.providerDraft))
    else {
      const provider = this.config.providers.find((item) => item.id === this.editedProviderId)
        ?? this.config.providers[0]
      if (provider) layout.append(this.providerForm(doc, provider))
    }
    wrapper.append(toolbar, layout)
    return wrapper
  }

  private providerForm(doc: Document, provider: ProviderConfig): HTMLElement {
    const form = this.providerFormShell(doc, provider, false)
    form.append(...this.providerFields(doc, provider))
    const actions = doc.createElement("div")
    actions.className = "rf-editor-actions rf-provider-actions"
    const test = this.commandButton(doc, "测试连接")
    test.addEventListener("click", () => void this.runConnectionTest(form, provider, test))
    actions.append(test)
    if (isLLMProvider(provider)) {
      const fetchModels = this.commandButton(doc, "获取模型")
      fetchModels.addEventListener("click", () => void this.loadProviderModels(form, provider, fetchModels))
      actions.append(fetchModels)
    }
    const duplicate = this.commandButton(doc, "复制")
    duplicate.addEventListener("click", () => void this.duplicateProvider(provider))
    actions.append(duplicate)
    if (this.config.providers.length > 1) {
      const remove = this.commandButton(doc, "删除", "danger")
      remove.addEventListener("click", () => void this.deleteProvider(provider.id))
      actions.append(remove)
    }
    form.append(actions)
    return form
  }

  private providerDraftForm(doc: Document, draft: OpenAICompatibleProviderConfig): HTMLElement {
    const form = this.providerFormShell(doc, draft, true)
    form.dataset.draft = "true"
    const values = structuredClone(draft)
    const fields = this.providerFields(doc, values, { autosave: false })
    form.append(...fields)
    const actions = doc.createElement("div")
    actions.className = "rf-editor-actions"
    const discard = this.commandButton(doc, "删除草稿", "danger")
    discard.addEventListener("click", () => {
      this.providerDraft = null
      this.render()
    })
    const save = this.commandButton(doc, "保存并添加", "primary")
    save.addEventListener("click", () => {
      try {
        const provider = this.readProviderForm(form, values)
        if (!provider.name.trim() || !provider.model.trim() || !provider.baseURL.trim()) {
          throw new Error("名称、API Base URL 和模型不能为空")
        }
        if (this.config.providers.some((item) => item.name === provider.name)) {
          throw new Error("Provider 名称不能重复")
        }
        const next = normalizeConfig({
          ...this.config,
          providers: [...this.config.providers, provider],
          selectedProviderId: provider.id,
        })
        this.providerDraft = null
        this.editedProviderId = provider.id
        void this.commit(next, true)
      } catch (error) {
        this.showMessage(error, true)
      }
    })
    actions.append(discard, save)
    form.append(actions)
    return form
  }

  private providerFormShell(doc: Document, provider: ProviderConfig, draft: boolean): HTMLFormElement {
    const form = doc.createElement("form")
    form.className = "rf-provider-form"
    form.addEventListener("submit", (event) => event.preventDefault())
    const header = doc.createElement("div")
    header.className = "rf-provider-heading"
    const heading = doc.createElement("h2")
    heading.textContent = draft ? "新建 Custom Provider" : provider.name
    header.append(heading)
    if (!draft) {
      const selected = doc.createElement("label")
      selected.className = "rf-provider-select"
      const radio = doc.createElement("input")
      radio.type = "radio"
      radio.name = "selectedProvider"
      radio.value = provider.id
      radio.checked = provider.id === this.config.selectedProviderId
      radio.addEventListener("change", () => {
        if (radio.checked) void this.commit({ ...this.config, selectedProviderId: provider.id })
      })
      selected.append(radio, doc.createTextNode("用于页面翻译"))
      header.append(selected)
    }
    form.append(header)
    return form
  }

  private providerFields(
    doc: Document,
    provider: ProviderConfig,
    options: { autosave?: boolean } = {},
  ): HTMLElement[] {
    const autosave = options.autosave !== false
    const fields: HTMLElement[] = []
    const saveFrom = (control: HTMLElement, immediate = false) => {
      if (!autosave) return
      control.addEventListener(immediate ? "input" : "change", () => {
        try {
          const form = control.closest("form")
          if (!form) return
          const nextProvider = this.readProviderForm(form, provider)
          if (this.config.providers.some((item) => item.id !== provider.id && item.name === nextProvider.name)) {
            throw new Error("Provider 名称不能重复")
          }
          this.replaceProviderLocally(nextProvider)
          if (control.getAttribute("name") === "name") {
            const item = [...doc.querySelectorAll<HTMLElement>(".rf-provider-item")]
              .find((element) => element.dataset.providerId === provider.id)
              ?.querySelector("span")
            if (item) item.textContent = nextProvider.name
            const heading = form.querySelector("h2")
            if (heading) heading.textContent = nextProvider.name
          }
          void this.commit(this.config)
        } catch (error) {
          this.showMessage(error, true)
        }
      })
    }
    const addInput = (label: string, name: string, value: string, type: string, immediate = false) => {
      const input = this.inputField(doc, label, name, value, type)
      saveFrom(input, immediate)
      fields.push(input.closest("label") as HTMLElement)
      return input
    }

    addInput("名称", "name", provider.name, "text", true)
    const description = this.textareaField(
      doc,
      "描述",
      "description",
      provider.description ?? "",
      "可选，用于说明用途、模型或费用。",
    )
    description.closest("label")?.classList.add("rf-compact-textarea")
    saveFrom(description, true)
    fields.push(description.closest("label") as HTMLElement)
    const enabled = this.toggleField(doc, "启用 Provider", "停用后不会用于页面翻译或语言检测。", provider.enabled)
    enabled.name = "enabled"
    saveFrom(enabled)
    fields.push(enabled.closest("label") as HTMLElement)
    addInput("API Key", "apiKey", provider.apiKey, "password")

    if (isLLMProvider(provider)) {
      addInput("API Base URL", "baseURL", provider.baseURL, "url")
      const model = addInput("模型", "model", provider.model, "text")
      const presets = PROVIDER_MODEL_PRESETS[provider.provider]
      if (presets.length > 0) {
        const list = doc.createElement("datalist")
        list.id = `rf-models-${provider.id}`
        for (const value of presets) {
          const option = doc.createElement("option")
          option.value = value
          list.append(option)
        }
        model.setAttribute("list", list.id)
        model.closest("label")?.append(list)
      }
      const customModel = this.toggleField(
        doc,
        "使用自定义模型",
        "开启后可输入预设列表之外的模型 ID。",
        provider.provider === "openai-compatible" || provider.isCustomModel,
      )
      customModel.name = "isCustomModel"
      if (provider.provider === "openai-compatible") customModel.disabled = true
      model.addEventListener("input", () => {
        customModel.checked = presets.length === 0 || !presets.includes(model.value as never)
      })
      customModel.addEventListener("change", () => {
        const firstPreset = presets[0]
        if (!customModel.checked && firstPreset && !presets.includes(model.value as never)) {
          model.value = firstPreset
          model.dispatchEvent(new Event("change", { bubbles: true }))
        }
      })
      saveFrom(customModel)
      fields.push(customModel.closest("label") as HTMLElement)
      if (provider.provider === "openai" || provider.provider === "deepseek" || provider.provider === "xai") {
        const reasoning = this.selectField(doc, "推理等级", provider.reasoning, AI_SDK_REASONING_VALUES.map(
          (value) => [value, value === "provider-default" ? "Provider 默认" : value] as [string, string],
        ))
        reasoning.name = "reasoning"
        saveFrom(reasoning)
        const label = reasoning.closest("label") as HTMLElement
        const hint = doc.createElement("small")
        hint.textContent = "控制模型思考强度；更高等级通常增加延迟和费用。"
        label.append(hint)
        fields.push(label)
      }

      const advanced = doc.createElement("details")
      advanced.className = "rf-advanced-options"
      const summary = doc.createElement("summary")
      summary.textContent = "高级选项"
      const body = doc.createElement("div")
      body.className = "rf-advanced-body"
      const temperature = addInput("Temperature", "temperature", provider.temperature?.toString() ?? "", "number")
      temperature.min = "0"
      temperature.step = "0.1"
      const temperatureField = fields.pop()
      const providerOptions = this.textareaField(
        doc,
        "Provider Options",
        "providerOptions",
        provider.providerOptions === undefined ? "" : JSON.stringify(provider.providerOptions, null, 2),
        "AI SDK Provider 专属选项。留空采用模型推荐；保存 {} 会关闭推荐。",
      )
      saveFrom(providerOptions)
      const recommendation = getRecommendedProviderOptions(provider.model)
      if (recommendation) {
        const recommend = this.commandButton(doc, "应用模型推荐")
        recommend.className += " rf-inline-command"
        recommend.addEventListener("click", () => {
          providerOptions.value = JSON.stringify(recommendation, null, 2)
          providerOptions.dispatchEvent(new Event("change", { bubbles: true }))
        })
        providerOptions.closest("label")?.append(recommend)
      }
      const headers = this.textareaField(
        doc,
        "自定义 Headers",
        "headers",
        provider.headers === undefined ? "" : JSON.stringify(provider.headers, null, 2),
        "请求 Headers，值必须是字符串。留空使用 Provider 默认；{} 明确禁用默认 Headers。",
      )
      saveFrom(headers)
      body.append(
        temperatureField as HTMLElement,
        providerOptions.closest("label") as HTMLElement,
        headers.closest("label") as HTMLElement,
      )
      if (hasExtraBody(provider)) {
        const extraBody = this.textareaField(
          doc,
          "额外请求 Body",
          "extraBody",
          JSON.stringify(provider.extraBody, null, 2),
          "仅兼容端点使用。model、messages、prompt、stream 等核心字段不可覆盖。",
        )
        saveFrom(extraBody)
        body.append(extraBody.closest("label") as HTMLElement)
      }
      advanced.append(summary, body)
      fields.push(advanced)
    }
    return fields
  }

  private readProviderForm(
    form: HTMLFormElement,
    provider: OpenAICompatibleProviderConfig,
  ): OpenAICompatibleProviderConfig
  private readProviderForm(form: HTMLFormElement, provider: ProviderConfig): ProviderConfig
  private readProviderForm(form: HTMLFormElement, provider: ProviderConfig): ProviderConfig {
    const value = (name: string) => form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)?.value ?? ""
    const checked = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.checked ?? false
    const name = value("name").trim()
    if (!name) throw new Error("Provider 名称不能为空")
    const description = value("description").trim()
    const common = {
      name,
      ...(description ? { description } : { description: undefined }),
      enabled: checked("enabled"),
      apiKey: value("apiKey"),
    }
    switch (provider.provider) {
      case "deepl":
        return { ...provider, ...common }
      case "openai-compatible":
      case "openrouter": {
        const baseURL = value("baseURL").trim()
        const model = value("model").trim()
        if (!baseURL || !model) throw new Error("API Base URL 和模型不能为空")
        const temperature = parseOptionalTemperature(value("temperature"))
        const providerOptions = parseOptionalProviderOptions(value("providerOptions"))
        const headers = parseOptionalHeaders(value("headers"))
        const baseProvider = withoutOptionalAdvancedSettings(provider)
        return {
          ...baseProvider,
          ...common,
          baseURL,
          model,
          isCustomModel: checked("isCustomModel"),
          ...(temperature !== undefined && { temperature }),
          ...(providerOptions !== undefined && { providerOptions }),
          ...(headers !== undefined && { headers }),
          extraBody: parseExtraBody(value("extraBody")),
        }
      }
      case "openai":
      case "deepseek":
      case "xai": {
        const baseURL = value("baseURL").trim()
        const model = value("model").trim()
        if (!model) throw new Error("模型不能为空")
        const temperature = parseOptionalTemperature(value("temperature"))
        const providerOptions = parseOptionalProviderOptions(value("providerOptions"))
        const headers = parseOptionalHeaders(value("headers"))
        const baseProvider = withoutOptionalAdvancedSettings(provider)
        return {
          ...baseProvider,
          ...common,
          baseURL,
          model,
          isCustomModel: checked("isCustomModel"),
          reasoning: value("reasoning") as typeof provider.reasoning,
          ...(temperature !== undefined && { temperature }),
          ...(providerOptions !== undefined && { providerOptions }),
          ...(headers !== undefined && { headers }),
        }
      }
    }
  }

  private replaceProviderLocally(provider: ProviderConfig): void {
    this.config = normalizeConfig({
      ...this.config,
      providers: this.config.providers.map((item) => item.id === provider.id ? provider : item),
    })
  }

  private async runConnectionTest(
    form: HTMLFormElement,
    provider: ProviderConfig,
    button: HTMLButtonElement,
  ): Promise<void> {
    const originalText = button.textContent
    button.disabled = true
    button.textContent = "测试中..."
    try {
      const draft = this.readProviderForm(form, provider)
      await testProviderConnection(draft)
      this.showMessage("连接测试成功", false)
    } catch (error) {
      this.showMessage(error, true)
    } finally {
      button.disabled = false
      button.textContent = originalText
    }
  }

  private async loadProviderModels(
    form: HTMLFormElement,
    provider: LLMProviderConfig,
    button: HTMLButtonElement,
  ): Promise<void> {
    const originalText = button.textContent
    button.disabled = true
    button.textContent = "获取中..."
    try {
      const draft = this.readProviderForm(form, provider)
      if (!isLLMProvider(draft)) throw new Error("该 Provider 不支持模型列表")
      const models = await fetchProviderModels(draft)
      const model = form.querySelector<HTMLInputElement>('[name="model"]')
      if (!model) return
      let list = model.list
      if (!list) {
        list = form.ownerDocument.createElement("datalist")
        list.id = `rf-models-${provider.id}`
        model.setAttribute("list", list.id)
        model.closest("label")?.append(list)
      }
      list.replaceChildren(...models.map((value) => {
        const option = form.ownerDocument.createElement("option")
        option.value = value
        return option
      }))
      this.showMessage(`已获取 ${models.length} 个模型`, false)
    } catch (error) {
      this.showMessage(error, true)
    } finally {
      button.disabled = false
      button.textContent = originalText
    }
  }

  private async duplicateProvider(provider: ProviderConfig): Promise<void> {
    const duplicate = structuredClone(provider)
    duplicate.id = crypto.randomUUID()
    duplicate.name = uniqueProviderName(this.config, provider.name)
    const providers = [...this.config.providers, duplicate]
    this.editedProviderId = duplicate.id
    await this.commit({ ...this.config, providers }, true)
  }

  private async deleteProvider(providerId: string): Promise<void> {
    const providers = this.config.providers.filter((provider) => provider.id !== providerId)
    const fallback = providers.find((provider) =>
      isSelectedProviderConfigured({ ...this.config, providers, selectedProviderId: provider.id }),
    ) ?? providers.find((provider) => provider.enabled)
    const selectedProviderId = this.config.selectedProviderId === providerId
      ? (fallback?.id ?? "")
      : this.config.selectedProviderId
    this.editedProviderId = selectedProviderId
    await this.commit({ ...this.config, providers, selectedProviderId }, true)
  }

  private promptsPage(doc: Document): HTMLElement {
    const page = doc.createElement("div")
    page.className = "rf-prompt-page"
    const aware = this.toggleField(
      doc,
      "智慧上下文感知",
      "生成网页摘要并用于翻译提示词；页面标题、描述和正文上下文始终可用于 LLM 提示词。",
      this.config.translate.enableAIContentAware,
    )
    aware.addEventListener("change", () => {
      void this.commit({
        ...this.config,
        translate: { ...this.config.translate, enableAIContentAware: aware.checked },
      })
    })
    const tokenReference = doc.createElement("div")
    tokenReference.className = "rf-token-reference"
    for (const token of PROMPT_TOKENS) {
      const code = doc.createElement("code")
      code.textContent = `{{${token}}}`
      const description = doc.createElement("span")
      description.textContent = PROMPT_TOKEN_DESCRIPTIONS[token]
      tokenReference.append(code, description)
    }
    const promptGuide = doc.createElement("div")
    promptGuide.className = "rf-prompt-guide"
    const roleGuide = doc.createElement("p")
    roleGuide.textContent = "System Prompt 定义模型角色与规则；User Prompt 提供翻译请求，通常应包含 {{input}}。"
    const fallbackGuide = doc.createElement("p")
    fallbackGuide.textContent = "不可用的页面上下文会替换为稳定提示文本；{{webSummary}} 仅在智慧上下文启用且摘要成功时有内容。"
    promptGuide.append(roleGuide, fallbackGuide)
    page.append(
      this.sectionBlock(doc, "上下文", [aware.closest("label") as HTMLElement]),
      this.sectionBlock(doc, "模板参数", [tokenReference, promptGuide]),
    )

    const layout = doc.createElement("div")
    layout.className = "rf-prompt-layout"
    const list = doc.createElement("div")
    list.className = "rf-prompt-list"
    const promptActions = doc.createElement("div")
    promptActions.className = "rf-prompt-actions"
    const importButton = this.commandButton(doc, "导入提示词")
    const importInput = doc.createElement("input")
    importInput.type = "file"
    importInput.accept = ".json,application/json"
    importInput.hidden = true
    importButton.addEventListener("click", () => importInput.click())
    importInput.addEventListener("change", () => void this.importPrompts(importInput))
    const exportButton = this.commandButton(doc, "导出提示词")
    exportButton.addEventListener("click", () => {
      downloadText("read-frog-prompts.json", serializePrompts(this.config.translate.customPromptsConfig.patterns))
    })
    const add = this.commandButton(doc, "新增提示词", "primary")
    add.addEventListener("click", () => {
      this.editingPromptId = null
      this.promptDraft = createPromptDraft()
      this.render()
    })
    promptActions.append(importButton, exportButton, add, importInput)
    list.append(promptActions)
    list.append(this.promptListItem(doc, null, "默认提示词"))
    for (const prompt of this.config.translate.customPromptsConfig.patterns) {
      list.append(this.promptListItem(doc, prompt.id, prompt.name))
    }
    layout.append(list)
    if (this.promptDraft) layout.append(this.promptEditor(doc, this.promptDraft))
    else layout.append(this.defaultPromptPreview(doc))
    page.append(layout)
    return page
  }

  private promptListItem(doc: Document, id: string | null, name: string): HTMLElement {
    const row = doc.createElement("div")
    row.className = "rf-prompt-item"
    row.dataset.active = String(this.config.translate.customPromptsConfig.promptId === id)
    const select = doc.createElement("button")
    select.type = "button"
    select.textContent = name
    select.addEventListener("click", () => {
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          customPromptsConfig: { ...this.config.translate.customPromptsConfig, promptId: id },
        },
      }, true)
    })
    row.append(select)
    if (id) {
      const edit = this.commandButton(doc, "编辑")
      edit.addEventListener("click", () => {
        const prompt = this.config.translate.customPromptsConfig.patterns.find((item) => item.id === id)
        if (!prompt) return
        this.editingPromptId = id
        this.promptDraft = structuredClone(prompt)
        this.render()
      })
      row.append(edit)
    }
    return row
  }

  private defaultPromptPreview(doc: Document): HTMLElement {
    const panel = doc.createElement("div")
    panel.className = "rf-prompt-editor"
    const title = doc.createElement("h2")
    title.textContent = "默认提示词"
    const system = this.textareaField(doc, "System Prompt", "defaultSystemPrompt", DEFAULT_TRANSLATE_SYSTEM_PROMPT, "只读")
    system.readOnly = true
    const prompt = this.textareaField(doc, "User Prompt", "defaultPrompt", DEFAULT_TRANSLATE_PROMPT, "只读")
    prompt.readOnly = true
    panel.append(title, system.closest("label") as HTMLElement, prompt.closest("label") as HTMLElement)
    return panel
  }

  private promptEditor(doc: Document, draft: TranslatePromptConfig): HTMLElement {
    const panel = doc.createElement("form")
    panel.className = "rf-prompt-editor"
    panel.addEventListener("submit", (event) => event.preventDefault())
    const title = doc.createElement("h2")
    title.textContent = this.editingPromptId ? "编辑提示词" : "新增提示词"
    const name = this.inputField(doc, "名称", "promptName", draft.name, "text")
    const system = this.textareaField(doc, "System Prompt", "systemPrompt", draft.systemPrompt, "可插入下方 token")
    const prompt = this.textareaField(doc, "User Prompt", "prompt", draft.prompt, "必须包含或引用输入内容")
    let activeTextarea = system
    system.addEventListener("focus", () => { activeTextarea = system })
    prompt.addEventListener("focus", () => { activeTextarea = prompt })
    const tokens = doc.createElement("div")
    tokens.className = "rf-token-list"
    for (const token of PROMPT_TOKENS) {
      const button = this.commandButton(doc, `{{${token}}}`)
      button.addEventListener("click", () => {
        const start = activeTextarea.selectionStart
        const end = activeTextarea.selectionEnd
        activeTextarea.setRangeText(`{{${token}}}`, start, end, "end")
        activeTextarea.focus()
      })
      tokens.append(button)
    }
    const actions = doc.createElement("div")
    actions.className = "rf-editor-actions"
    const discard = this.commandButton(doc, this.editingPromptId ? "删除提示词" : "删除草稿", "danger")
    discard.addEventListener("click", () => {
      if (this.editingPromptId) void this.deletePrompt(this.editingPromptId)
      else {
        this.promptDraft = null
        this.render()
      }
    })
    const save = this.commandButton(doc, "保存提示词", "primary")
    save.addEventListener("click", () => {
      const next: TranslatePromptConfig = {
        id: draft.id,
        name: name.value.trim(),
        systemPrompt: system.value,
        prompt: prompt.value,
      }
      if (!next.name || !next.prompt.trim()) {
        this.showMessage("名称和 User Prompt 不能为空", true)
        return
      }
      const patterns = this.editingPromptId
        ? this.config.translate.customPromptsConfig.patterns.map((item) => item.id === next.id ? next : item)
        : [...this.config.translate.customPromptsConfig.patterns, next]
      this.promptDraft = null
      this.editingPromptId = null
      void this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          customPromptsConfig: { promptId: next.id, patterns },
        },
      }, true)
    })
    actions.append(discard, save)
    panel.append(
      title,
      name.closest("label") as HTMLElement,
      tokens,
      system.closest("label") as HTMLElement,
      prompt.closest("label") as HTMLElement,
      actions,
    )
    return panel
  }

  private async importPrompts(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0]
    if (!file) return
    try {
      const imported = parsePrompts(await readTextFile(file))
      await this.commit({
        ...this.config,
        translate: {
          ...this.config.translate,
          customPromptsConfig: {
            ...this.config.translate.customPromptsConfig,
            patterns: [...this.config.translate.customPromptsConfig.patterns, ...imported],
          },
        },
      }, true)
      this.showMessage("提示词已导入", false)
    } catch (error) {
      this.showMessage(error, true)
    } finally {
      input.value = ""
    }
  }

  private async deletePrompt(id: string): Promise<void> {
    const config = this.config.translate.customPromptsConfig
    const patterns = config.patterns.filter((prompt) => prompt.id !== id)
    this.promptDraft = null
    this.editingPromptId = null
    await this.commit({
      ...this.config,
      translate: {
        ...this.config.translate,
        customPromptsConfig: {
          promptId: config.promptId === id ? null : config.promptId,
          patterns,
        },
      },
    }, true)
  }

  private dataPage(doc: Document): HTMLElement {
    const page = doc.createElement("div")
    page.className = "rf-form-page"
    const actions = doc.createElement("div")
    actions.className = "rf-data-actions"
    const exportButton = this.commandButton(doc, "导出脱敏配置")
    exportButton.addEventListener("click", () => {
      downloadText("read-frog-userscript-config.json", JSON.stringify(createExportedConfig(this.config), null, 2))
    })
    const exportSecretsButton = this.commandButton(doc, "导出含密钥备份")
    let confirmSecretExport = false
    exportSecretsButton.addEventListener("click", () => {
      if (!confirmSecretExport) {
        confirmSecretExport = true
        exportSecretsButton.textContent = "再次点击导出明文密钥"
        return
      }
      downloadText(
        "read-frog-userscript-config-with-secrets.json",
        JSON.stringify(createExportedConfig(this.config, { includeSecrets: true }), null, 2),
      )
      confirmSecretExport = false
      exportSecretsButton.textContent = "导出含密钥备份"
    })
    const importButton = this.commandButton(doc, "导入配置")
    const file = doc.createElement("input")
    file.type = "file"
    file.accept = "application/json"
    file.hidden = true
    importButton.addEventListener("click", () => file.click())
    file.addEventListener("change", () => void this.importFile(file))
    const exportWarning = doc.createElement("p")
    exportWarning.className = "rf-hint"
    exportWarning.textContent = "脱敏配置不包含 API Key 和自定义请求头；含密钥备份会以明文保存，请勿分享。"
    actions.append(exportButton, exportSecretsButton, importButton, file)
    page.append(this.sectionBlock(doc, "配置", [actions, exportWarning]))
    return page
  }

  private shortcutField(
    doc: Document,
    labelText: string,
    shortcut: Config["shortcut"],
    onChange: (shortcut: Config["shortcut"]) => void,
  ): HTMLElement {
    const field = doc.createElement("div")
    field.className = "rf-shortcut-field"
    const copy = doc.createElement("div")
    const label = doc.createElement("strong")
    label.textContent = labelText
    const value = doc.createElement("span")
    value.textContent = shortcut.enabled ? formatShortcut(shortcut) : "已停用"
    copy.append(label, value)
    const controls = doc.createElement("div")
    controls.className = "rf-shortcut-controls"
    const enabled = doc.createElement("input")
    enabled.type = "checkbox"
    enabled.checked = shortcut.enabled
    enabled.setAttribute("aria-label", `启用${labelText}`)
    enabled.addEventListener("change", () => {
      const next = { ...shortcut, enabled: enabled.checked }
      value.textContent = next.enabled ? formatShortcut(next) : "已停用"
      onChange(next)
    })
    const record = this.commandButton(doc, "录制")
    record.addEventListener("click", () => {
      record.textContent = "请按快捷键..."
      const keydown = (event: KeyboardEvent) => {
        event.preventDefault()
        event.stopPropagation()
        if (event.key === "Escape") {
          cleanup()
          return
        }
        const next = shortcutFromKeyboardEvent(event)
        if (!next) return
        value.textContent = formatShortcut(next)
        enabled.checked = true
        cleanup()
        onChange(next)
      }
      const cleanup = () => {
        doc.removeEventListener("keydown", keydown, true)
        record.textContent = "录制"
      }
      doc.addEventListener("keydown", keydown, true)
    })
    controls.append(enabled, record)
    field.append(copy, controls)
    return field
  }

  private sectionBlock(doc: Document, titleText: string, children: HTMLElement[]): HTMLElement {
    const section = doc.createElement("section")
    section.className = "rf-settings-section"
    const title = doc.createElement("h2")
    title.textContent = titleText
    section.append(title, ...children)
    return section
  }

  private selectField(doc: Document, labelText: string, value: string, options: [string, string][]): HTMLSelectElement {
    const field = this.field(doc, labelText)
    const select = doc.createElement("select")
    for (const [optionValue, optionLabel] of options) {
      const option = doc.createElement("option")
      option.value = optionValue
      option.textContent = optionLabel
      option.selected = optionValue === value
      select.append(option)
    }
    field.append(select)
    return select
  }

  private inputField(doc: Document, labelText: string, name: string, value: string, type: string): HTMLInputElement {
    const field = this.field(doc, labelText)
    const input = doc.createElement("input")
    input.name = name
    input.type = type
    input.value = value
    input.autocomplete = "off"
    field.append(input)
    return input
  }

  private textareaField(doc: Document, labelText: string, name: string, value: string, hintText: string): HTMLTextAreaElement {
    const field = this.field(doc, labelText)
    const textarea = doc.createElement("textarea")
    textarea.name = name
    textarea.value = value
    textarea.spellcheck = false
    const hint = doc.createElement("small")
    hint.textContent = hintText
    field.append(textarea, hint)
    return textarea
  }

  private toggleField(doc: Document, labelText: string, hintText: string, checked: boolean): HTMLInputElement {
    const field = doc.createElement("label")
    field.className = "rf-toggle-field"
    const input = doc.createElement("input")
    input.type = "checkbox"
    input.checked = checked
    const copy = doc.createElement("span")
    const title = doc.createElement("strong")
    title.textContent = labelText
    const hint = doc.createElement("small")
    hint.textContent = hintText
    copy.append(title, hint)
    field.append(input, copy)
    return input
  }

  private field(doc: Document, labelText: string): HTMLLabelElement {
    const field = doc.createElement("label")
    field.className = "rf-field"
    const label = doc.createElement("span")
    label.textContent = labelText
    field.append(label)
    return field
  }

  private commandButton(
    doc: Document,
    label: string,
    variant: "default" | "primary" | "danger" = "default",
  ): HTMLButtonElement {
    const button = doc.createElement("button")
    button.type = "button"
    button.className = variant === "primary" ? "rf-primary-button" : "rf-secondary-button"
    if (variant === "danger") button.dataset.danger = "true"
    button.textContent = label
    return button
  }

  private async commit(config: Config, rerender = false): Promise<void> {
    const normalized = normalizeConfig(config)
    this.config = normalized
    if (rerender) this.render()
    this.saveChain = this.saveChain.then(async () => {
      await this.options.onSave(normalized)
      this.showMessage("已自动保存", false)
    }).catch((error: unknown) => {
      this.showMessage(error, true)
    })
    await this.saveChain
  }

  private async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0]
    if (!file) return
    try {
      const imported = parseExportedConfig(await readTextFile(file))
      this.editedProviderId = imported.selectedProviderId
      await this.commit(imported, true)
      this.showMessage("配置已导入", false)
    } catch (error) {
      this.showMessage(error, true)
    } finally {
      input.value = ""
    }
  }

  private async clearCacheWithConfirmation(button: HTMLButtonElement): Promise<void> {
    if (button.dataset.confirm !== "true") {
      button.dataset.confirm = "true"
      button.textContent = "再次点击确认清除"
      window.setTimeout(() => {
        if (button.dataset.confirm === "true") {
          delete button.dataset.confirm
          button.textContent = "清除翻译缓存"
        }
      }, 5000)
      return
    }
    button.disabled = true
    try {
      await this.options.onClearCache()
      this.showMessage("缓存已清除", false)
    } catch (error) {
      this.showMessage(error, true)
    } finally {
      delete button.dataset.confirm
      button.textContent = "清除翻译缓存"
      button.disabled = false
    }
  }

  private showMessage(value: unknown, isError: boolean): void {
    if (!this.message) return
    this.message.hidden = false
    this.message.dataset.error = String(isError)
    this.message.textContent = value instanceof Error ? value.message : String(value)
  }
}
