import type { Config, ShortcutConfig } from "@/config/types"

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
}

function matchesShortcut(event: KeyboardEvent, shortcut: ShortcutConfig): boolean {
  return shortcut.enabled &&
    event.code === shortcut.code &&
    event.altKey === shortcut.alt &&
    event.ctrlKey === shortcut.control &&
    event.metaKey === shortcut.meta &&
    event.shiftKey === shortcut.shift
}

export function bindShortcuts(
  config: Config,
  actions: {
    onToggleTranslation: () => void
    onToggleMode: () => void
  },
): () => void {
  const handler = (event: KeyboardEvent) => {
    if (isEditableTarget(event.target)) return
    if (matchesShortcut(event, config.shortcut)) {
      event.preventDefault()
      event.stopPropagation()
      actions.onToggleTranslation()
      return
    }
    if (matchesShortcut(event, config.modeShortcut)) {
      event.preventDefault()
      event.stopPropagation()
      actions.onToggleMode()
    }
  }
  window.addEventListener("keydown", handler)
  return () => window.removeEventListener("keydown", handler)
}

export function formatShortcut(shortcut: ShortcutConfig): string {
  const parts = [
    shortcut.control ? "Control" : "",
    shortcut.alt ? "Option" : "",
    shortcut.shift ? "Shift" : "",
    shortcut.meta ? "Command" : "",
    shortcut.code.replace(/^Key/, "").replace(/^Digit/, ""),
  ].filter(Boolean)
  return parts.join("+")
}

export function shortcutFromKeyboardEvent(event: KeyboardEvent): ShortcutConfig | null {
  if (["Alt", "Control", "Meta", "Shift"].includes(event.key)) return null
  if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) return null
  return {
    enabled: true,
    code: event.code,
    alt: event.altKey,
    control: event.ctrlKey,
    meta: event.metaKey,
    shift: event.shiftKey,
  }
}
