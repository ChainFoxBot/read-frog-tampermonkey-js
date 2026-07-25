import { bindUrlChange } from "@/runtime/url-change"

describe("SPA URL change listener", () => {
  it("reports pushState and replaceState changes once", () => {
    const changes: Array<{ from: string; to: string }> = []
    history.replaceState({}, "", "/start")
    const cleanup = bindUrlChange((detail) => changes.push(detail))

    history.pushState({}, "", "/next")
    history.replaceState({}, "", "/final")
    history.replaceState({}, "", "/final")

    expect(changes.map((change) => [new URL(change.from).pathname, new URL(change.to).pathname])).toEqual([
      ["/start", "/next"],
      ["/next", "/final"],
    ])
    cleanup()
  })

  it("does not overwrite a history wrapper installed after Read Frog", () => {
    const originalPush = Object.getOwnPropertyDescriptor(history, "pushState")
    const originalReplace = Object.getOwnPropertyDescriptor(history, "replaceState")
    const cleanup = bindUrlChange(() => undefined)
    const laterPushState = vi.fn(history.pushState.bind(history))
    const laterReplaceState = vi.fn(history.replaceState.bind(history))
    history.pushState = laterPushState
    history.replaceState = laterReplaceState

    try {
      cleanup()
      expect(Object.getOwnPropertyDescriptor(history, "pushState")?.value).toBe(laterPushState)
      expect(Object.getOwnPropertyDescriptor(history, "replaceState")?.value).toBe(
        laterReplaceState,
      )
    } finally {
      if (originalPush) Object.defineProperty(history, "pushState", originalPush)
      else Reflect.deleteProperty(history, "pushState")
      if (originalReplace) Object.defineProperty(history, "replaceState", originalReplace)
      else Reflect.deleteProperty(history, "replaceState")
    }
  })

  it("restores original history methods on cleanup", () => {
    const originalPush = Object.getOwnPropertyDescriptor(history, "pushState")
    const originalReplace = Object.getOwnPropertyDescriptor(history, "replaceState")
    const cleanup = bindUrlChange(() => undefined)
    expect(Object.getOwnPropertyDescriptor(history, "pushState")).not.toEqual(originalPush)
    expect(Object.getOwnPropertyDescriptor(history, "replaceState")).not.toEqual(originalReplace)
    cleanup()
    expect(Object.getOwnPropertyDescriptor(history, "pushState")).toEqual(originalPush)
    expect(Object.getOwnPropertyDescriptor(history, "replaceState")).toEqual(originalReplace)
  })
})
