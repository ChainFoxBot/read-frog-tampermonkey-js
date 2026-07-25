import { registerSettingsMenu } from "@/platform/menu"

describe("Tampermonkey settings menu", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("registers and unregisters with the modern GM API", async () => {
    let menuAction: (() => void) | undefined
    const registerMenuCommand = vi.fn((_name: string, onClick: () => void) => {
      menuAction = onClick
      return Promise.resolve(7)
    })
    const unregisterMenuCommand = vi.fn(() => Promise.resolve())
    vi.stubGlobal("GM", { registerMenuCommand, unregisterMenuCommand })
    const onOpen = vi.fn()

    const unregister = registerSettingsMenu(onOpen)

    await vi.waitFor(() => expect(registerMenuCommand).toHaveBeenCalledWith(
      "打开 Read Frog 设置",
      expect.any(Function),
    ))
    menuAction?.()
    expect(onOpen).toHaveBeenCalledOnce()

    unregister()
    await vi.waitFor(() => expect(unregisterMenuCommand).toHaveBeenCalledWith(7))
  })

  it("falls back to the legacy userscript menu API", () => {
    let menuAction: (() => void) | undefined
    const registerMenuCommand = vi.fn((_name: string, onClick: () => void) => {
      menuAction = onClick
      return 9
    })
    const unregisterMenuCommand = vi.fn()
    vi.stubGlobal("GM", undefined)
    vi.stubGlobal("GM_registerMenuCommand", registerMenuCommand)
    vi.stubGlobal("GM_unregisterMenuCommand", unregisterMenuCommand)
    const onOpen = vi.fn()

    const unregister = registerSettingsMenu(onOpen)

    expect(registerMenuCommand).toHaveBeenCalledWith("打开 Read Frog 设置", expect.any(Function))
    menuAction?.()
    expect(onOpen).toHaveBeenCalledOnce()

    unregister()
    expect(unregisterMenuCommand).toHaveBeenCalledWith(9)
  })
})
