const SETTINGS_PAGE_HASH_PREFIX = "#__read_frog_userscript_settings__="

export interface SettingsTabHandle extends Tampermonkey.OpenTabObject {
  focus?: () => void
}

interface ModernTabAPI {
  openInTab?: (
    url: string,
    options?: Tampermonkey.OpenTabOptions | boolean,
  ) => Promise<SettingsTabHandle>
}

export function settingsPageSessionId(location: Location = window.location): string | null {
  if (!location.hash.startsWith(SETTINGS_PAGE_HASH_PREFIX)) return null
  try {
    const sessionId = decodeURIComponent(location.hash.slice(SETTINGS_PAGE_HASH_PREFIX.length))
    return /^[0-9a-f-]{36}$/i.test(sessionId) ? sessionId : null
  } catch {
    return null
  }
}

export function settingsPageURL(
  sessionId: string,
  location: Location = window.location,
): string {
  const url = new URL(location.href)
  url.hash = `${SETTINGS_PAGE_HASH_PREFIX.slice(1)}${encodeURIComponent(sessionId)}`
  return url.href
}

export async function openSettingsTab(
  sessionId: string,
  location: Location = window.location,
): Promise<SettingsTabHandle> {
  const url = settingsPageURL(sessionId, location)
  const options: Tampermonkey.OpenTabOptions = {
    active: true,
    insert: true,
    setParent: true,
  }
  const modern = typeof GM === "undefined" ? undefined : GM as typeof GM & ModernTabAPI

  if (typeof modern?.openInTab === "function") {
    return await modern.openInTab(url, options)
  }
  if (typeof GM_openInTab === "function") {
    return GM_openInTab(url, options)
  }
  throw new Error("Tampermonkey 未提供 GM.openInTab，无法打开 Read Frog 设置")
}

export function claimSettingsDocument(doc: Document = document): Window {
  window.stop()
  doc.documentElement.replaceChildren(doc.createElement("head"), doc.createElement("body"))
  return window
}
