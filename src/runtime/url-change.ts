export interface UrlChangeDetail {
  from: string
  to: string
}

export function bindUrlChange(onChange: (detail: UrlChangeDetail) => void): () => void {
  let currentUrl = window.location.href
  const notify = () => {
    const nextUrl = window.location.href
    if (nextUrl === currentUrl) return
    const detail = { from: currentUrl, to: nextUrl }
    currentUrl = nextUrl
    onChange(detail)
  }

  const pushStateDescriptor = Object.getOwnPropertyDescriptor(history, "pushState")
  const replaceStateDescriptor = Object.getOwnPropertyDescriptor(history, "replaceState")
  const callPushState = history.pushState.bind(history)
  const callReplaceState = history.replaceState.bind(history)
  let active = true
  const wrappedPushState: History["pushState"] = function (...args) {
    callPushState(...args)
    if (active) notify()
  }
  const wrappedReplaceState: History["replaceState"] = function (...args) {
    callReplaceState(...args)
    if (active) notify()
  }
  history.pushState = wrappedPushState
  history.replaceState = wrappedReplaceState

  window.addEventListener("popstate", notify)
  window.addEventListener("hashchange", notify)

  return () => {
    active = false
    if (history.pushState === wrappedPushState) {
      if (pushStateDescriptor) Object.defineProperty(history, "pushState", pushStateDescriptor)
      else Reflect.deleteProperty(history, "pushState")
    }
    if (history.replaceState === wrappedReplaceState) {
      if (replaceStateDescriptor) Object.defineProperty(history, "replaceState", replaceStateDescriptor)
      else Reflect.deleteProperty(history, "replaceState")
    }
    window.removeEventListener("popstate", notify)
    window.removeEventListener("hashchange", notify)
  }
}
