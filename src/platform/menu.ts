const SETTINGS_MENU_LABEL = "打开 Read Frog 设置"

type ModernMenuAPI = {
  registerMenuCommand?: (name: string, onClick: () => void) => Promise<number>
  unregisterMenuCommand?: (menuCommandId: number) => Promise<void>
}

export function registerSettingsMenu(onOpen: () => void): () => void {
  let disposed = false
  let unregister: (() => void) | null = null
  const modern = typeof GM === "undefined" ? undefined : GM as typeof GM & ModernMenuAPI

  if (typeof modern?.registerMenuCommand === "function") {
    void modern.registerMenuCommand(SETTINGS_MENU_LABEL, onOpen).then((menuCommandId) => {
      const remove = () => {
        if (typeof modern.unregisterMenuCommand === "function") {
          void modern.unregisterMenuCommand(menuCommandId)
        }
      }
      if (disposed) remove()
      else unregister = remove
    })
    return () => {
      disposed = true
      unregister?.()
    }
  }

  if (typeof GM_registerMenuCommand === "function") {
    const menuCommandId = GM_registerMenuCommand(SETTINGS_MENU_LABEL, onOpen)
    unregister = () => {
      if (typeof GM_unregisterMenuCommand === "function") {
        GM_unregisterMenuCommand(menuCommandId)
      }
    }
  }

  return () => {
    disposed = true
    unregister?.()
  }
}
