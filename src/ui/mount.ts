import { isSelectedProviderConfigured } from "@/config/providers"
import type { Config } from "@/config/types"
import logoURL from "@/assets/read-frog.png"
import { PageTranslationManager, type PageTranslationState } from "@/runtime/page-translation"
import type { LanguageDetectionResult } from "@/translation/language-detection"
import { languageSkipConflictMessage } from "@/translation/language-skip-conflict"
import { UI_STYLES } from "@/ui/styles"

interface MountOptions {
  config: Config
  manager: PageTranslationManager
  onConfigSave: (config: Config) => Promise<void>
  onClearCache: () => Promise<void>
}

interface PendingDrag {
  pointerId: number
  startClientX: number
  startClientY: number
  currentClientX: number
  currentClientY: number
  pointerOffsetX: number
  pointerOffsetY: number
  hasActiveDrag: boolean
  longPressTimerId: number
}

const LONG_PRESS_DELAY_MS = 350
const DRAG_START_DISTANCE_PX = 6
const FLOATING_BUTTON_SIZE_PX = 44
const MIN_FLOATING_TOP_PX = 30

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function mountUI(options: MountOptions): {
  updateConfig: (config: Config) => void
  destroy: () => void
} {
  const host = document.createElement("div")
  host.id = "read-frog-userscript-ui"
  host.className = "notranslate"
  const shadow = host.attachShadow({ mode: "open" })
  const style = document.createElement("style")
  style.textContent = UI_STYLES
  shadow.append(style)

  const root = document.createElement("div")
  root.className = "rf-root"
  const float = document.createElement("div")
  float.className = "rf-float"
  float.dataset.side = options.config.floatingButton.side

  const main = document.createElement("button")
  main.type = "button"
  main.className = "rf-main-button"
  main.title = "开始翻译"
  main.setAttribute("aria-label", "开始翻译")
  const visual = document.createElement("span")
  visual.className = "rf-main-visual"
  const logo = document.createElement("img")
  logo.src = logoURL
  logo.alt = ""
  visual.append(logo)
  const status = document.createElement("span")
  status.className = "rf-status"
  status.hidden = true
  visual.append(status)
  main.append(visual)

  float.append(main)
  root.append(float)
  shadow.append(root)
  document.documentElement.append(host)

  let detectedLanguage: LanguageDetectionResult | null = null
  let pendingDrag: PendingDrag | null = null
  let dragPosition: { x: number; y: number } | null = null
  let previousUserSelect: string | null = null

  const updateState = (next: PageTranslationState) => {
    const active = next === "active"
    const busy = next === "starting" || next === "stopping"
    main.disabled = busy
    main.title = active ? "还原网页" : busy ? "正在切换翻译" : "开始翻译"
    main.setAttribute("aria-label", main.title)
    status.hidden = !active
    main.dataset.active = String(active)
  }
  const unsubscribe = options.manager.onStateChange(updateState)
  const unsubscribeDetection = options.manager.onDetectedLanguageChange((result) => {
    detectedLanguage = result
  })

  const toggleTranslation = () => {
    if (!options.manager.isActive) {
      if (!isSelectedProviderConfigured(options.config)) {
        console.error("请通过 Tampermonkey 脚本菜单打开 Read Frog 设置并配置翻译服务")
        return
      }
      const conflict = languageSkipConflictMessage(options.config, detectedLanguage)
      if (conflict) {
        console.error(conflict)
        return
      }
    }
    void options.manager.toggle().catch((error) => console.error(error))
  }

  const setPosition = () => {
    float.dataset.side = options.config.floatingButton.side
    float.style.top = `${options.config.floatingButton.position * 100}vh`
    float.style.left = ""
    float.style.right = ""
  }

  const handleResize = () => setPosition()
  window.addEventListener("resize", handleResize)

  const updateDragPreview = () => {
    if (!pendingDrag) return
    const x = clamp(
      pendingDrag.currentClientX - pendingDrag.pointerOffsetX,
      0,
      Math.max(0, window.innerWidth - FLOATING_BUTTON_SIZE_PX),
    )
    const y = clamp(
      pendingDrag.currentClientY - pendingDrag.pointerOffsetY,
      0,
      Math.max(0, window.innerHeight - FLOATING_BUTTON_SIZE_PX),
    )
    dragPosition = { x, y }
    float.style.left = `${x}px`
    float.style.right = "auto"
    float.style.top = `${y}px`
  }

  const startActiveDrag = () => {
    if (!pendingDrag || pendingDrag.hasActiveDrag) return
    pendingDrag.hasActiveDrag = true
    float.dataset.dragging = "true"
    previousUserSelect = document.body.style.userSelect
    document.body.style.userSelect = "none"
    updateDragPreview()
  }

  const finishPointerInteraction = (event: PointerEvent, shouldClick: boolean) => {
    if (!pendingDrag || pendingDrag.pointerId !== event.pointerId) return
    const completed = pendingDrag
    window.clearTimeout(completed.longPressTimerId)
    pendingDrag = null
    if (
      typeof main.hasPointerCapture === "function" &&
      typeof main.releasePointerCapture === "function" &&
      main.hasPointerCapture(event.pointerId)
    ) {
      main.releasePointerCapture(event.pointerId)
    }

    if (completed.hasActiveDrag) {
      const position = dragPosition ?? {
        x: completed.currentClientX - completed.pointerOffsetX,
        y: completed.currentClientY - completed.pointerOffsetY,
      }
      const nextSide: Config["floatingButton"]["side"] =
        position.x + FLOATING_BUTTON_SIZE_PX / 2 < window.innerWidth / 2 ? "left" : "right"
      const maxTop = Math.max(
        MIN_FLOATING_TOP_PX,
        window.innerHeight - FLOATING_BUTTON_SIZE_PX,
      )
      const nextPosition = clamp(position.y, MIN_FLOATING_TOP_PX, maxTop) / Math.max(1, window.innerHeight)
      const previous = options.config
      const next = {
        ...previous,
        floatingButton: { side: nextSide, position: nextPosition },
      }
      options.config = next
      delete float.dataset.dragging
      if (previousUserSelect !== null) document.body.style.userSelect = previousUserSelect
      previousUserSelect = null
      dragPosition = null
      setPosition()
      void options.onConfigSave(next).catch((error) => {
        options.config = previous
        setPosition()
        console.error(error)
      })
      return
    }

    delete float.dataset.dragging
    if (previousUserSelect !== null) document.body.style.userSelect = previousUserSelect
    previousUserSelect = null
    dragPosition = null
    setPosition()
    if (shouldClick) toggleTranslation()
  }

  main.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    const rect = main.getBoundingClientRect()
    event.preventDefault()
    if (typeof main.setPointerCapture === "function") main.setPointerCapture(event.pointerId)
    pendingDrag = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      currentClientX: event.clientX,
      currentClientY: event.clientY,
      pointerOffsetX: event.clientX - rect.left,
      pointerOffsetY: event.clientY - rect.top,
      hasActiveDrag: false,
      longPressTimerId: window.setTimeout(startActiveDrag, LONG_PRESS_DELAY_MS),
    }
  })
  main.addEventListener("pointermove", (event) => {
    if (!pendingDrag || pendingDrag.pointerId !== event.pointerId) return
    pendingDrag.currentClientX = event.clientX
    pendingDrag.currentClientY = event.clientY
    if (!pendingDrag.hasActiveDrag && Math.hypot(
      event.clientX - pendingDrag.startClientX,
      event.clientY - pendingDrag.startClientY,
    ) > DRAG_START_DISTANCE_PX) {
      startActiveDrag()
    }
    if (pendingDrag.hasActiveDrag) updateDragPreview()
  })
  main.addEventListener("pointerup", (event) => finishPointerInteraction(event, true))
  main.addEventListener("pointercancel", (event) => finishPointerInteraction(event, false))
  main.addEventListener("click", (event) => {
    if (event.detail === 0) toggleTranslation()
  })

  setPosition()

  return {
    updateConfig: (config) => {
      options.config = config
      setPosition()
    },
    destroy: () => {
      if (pendingDrag) window.clearTimeout(pendingDrag.longPressTimerId)
      if (previousUserSelect !== null) document.body.style.userSelect = previousUserSelect
      previousUserSelect = null
      unsubscribe()
      unsubscribeDetection()
      window.removeEventListener("resize", handleResize)
      host.remove()
    },
  }
}
