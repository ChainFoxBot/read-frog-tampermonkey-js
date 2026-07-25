import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config } from "@/config/types"
import { CONFIG_KEY, onRemoteConfigChange } from "@/platform/storage"

describe("cross-tab config synchronization", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("handles only remote modern GM storage changes and unregisters", async () => {
    let changeListener: Tampermonkey.ValueChangeListener | undefined
    const addValueChangeListener = vi.fn((_key: string, listener: Tampermonkey.ValueChangeListener) => {
      changeListener = listener
      return Promise.resolve(11)
    })
    const removeValueChangeListener = vi.fn(() => Promise.resolve())
    vi.stubGlobal("GM", { addValueChangeListener, removeValueChangeListener })
    const listener = vi.fn<(config: Config) => void>()

    const unregister = onRemoteConfigChange(listener)
    await vi.waitFor(() => expect(addValueChangeListener).toHaveBeenCalledWith(
      CONFIG_KEY,
      expect.any(Function),
    ))

    changeListener?.(CONFIG_KEY, null, DEFAULT_CONFIG, false)
    expect(listener).not.toHaveBeenCalled()
    changeListener?.(CONFIG_KEY, null, {
      ...DEFAULT_CONFIG,
      language: { ...DEFAULT_CONFIG.language, targetCode: "ja" },
    }, true)
    expect(listener.mock.calls[0]?.[0].language.targetCode).toBe("ja")

    unregister()
    await vi.waitFor(() => expect(removeValueChangeListener).toHaveBeenCalledWith(11))
  })

  it("falls back to legacy listeners when modern registration fails", async () => {
    let changeListener: Tampermonkey.ValueChangeListener | undefined
    const addValueChangeListener = vi.fn(() => Promise.reject(new Error("registration failed")))
    const legacyAddValueChangeListener = vi.fn((
      _key: string,
      listener: Tampermonkey.ValueChangeListener,
    ) => {
      changeListener = listener
      return 13
    })
    const removeValueChangeListener = vi.fn()
    vi.stubGlobal("GM", { addValueChangeListener })
    vi.stubGlobal("GM_addValueChangeListener", legacyAddValueChangeListener)
    vi.stubGlobal("GM_removeValueChangeListener", removeValueChangeListener)
    const listener = vi.fn()

    const unregister = onRemoteConfigChange(listener)
    await vi.waitFor(() => expect(legacyAddValueChangeListener).toHaveBeenCalledWith(
      CONFIG_KEY,
      expect.any(Function),
    ))
    changeListener?.(CONFIG_KEY, null, DEFAULT_CONFIG, true)
    expect(listener).toHaveBeenCalledOnce()

    unregister()
    expect(removeValueChangeListener).toHaveBeenCalledWith(13)
  })

  it("supports legacy GM storage listeners", () => {
    let changeListener: Tampermonkey.ValueChangeListener | undefined
    const addValueChangeListener = vi.fn((_key: string, listener: Tampermonkey.ValueChangeListener) => {
      changeListener = listener
      return 12
    })
    const removeValueChangeListener = vi.fn()
    vi.stubGlobal("GM", undefined)
    vi.stubGlobal("GM_addValueChangeListener", addValueChangeListener)
    vi.stubGlobal("GM_removeValueChangeListener", removeValueChangeListener)
    const listener = vi.fn()

    const unregister = onRemoteConfigChange(listener)
    changeListener?.(CONFIG_KEY, null, DEFAULT_CONFIG, true)
    expect(listener).toHaveBeenCalledOnce()

    unregister()
    expect(removeValueChangeListener).toHaveBeenCalledWith(12)
  })
})
