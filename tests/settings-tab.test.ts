import {
  openSettingsTab,
  settingsPageSessionId,
  settingsPageURL,
} from "@/platform/settings-tab"

const SESSION_ID = "123e4567-e89b-12d3-a456-426614174000"

describe("Tampermonkey settings tab", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("encodes and recognizes a settings-page session", () => {
    const location = new URL("https://example.com/article?query=1") as unknown as Location
    const url = settingsPageURL(SESSION_ID, location)

    expect(url).toBe(
      `https://example.com/article?query=1#__read_frog_userscript_settings__=${SESSION_ID}`,
    )
    expect(settingsPageSessionId(new URL(url) as unknown as Location)).toBe(SESSION_ID)
    expect(settingsPageSessionId(new URL("https://example.com/#other") as unknown as Location)).toBeNull()
  })

  it("ignores a malformed settings-page fragment", () => {
    const location = new URL(
      "https://example.com/#__read_frog_userscript_settings__=%E0%A4%A",
    ) as unknown as Location

    expect(settingsPageSessionId(location)).toBeNull()
  })

  it("opens through the modern extension tab API", async () => {
    const tab = { close: vi.fn(), closed: false }
    const openInTab = vi.fn(() => Promise.resolve(tab))
    vi.stubGlobal("GM", { openInTab })
    const location = new URL("https://example.com/article") as unknown as Location

    await expect(openSettingsTab(SESSION_ID, location)).resolves.toBe(tab)
    expect(openInTab).toHaveBeenCalledWith(
      `https://example.com/article#__read_frog_userscript_settings__=${SESSION_ID}`,
      { active: true, insert: true, setParent: true },
    )
  })

  it("falls back to the legacy extension tab API", async () => {
    const tab = { close: vi.fn(), closed: false }
    const openInTab = vi.fn(() => tab)
    vi.stubGlobal("GM", undefined)
    vi.stubGlobal("GM_openInTab", openInTab)
    const location = new URL("https://example.com/article") as unknown as Location

    await expect(openSettingsTab(SESSION_ID, location)).resolves.toBe(tab)
    expect(openInTab).toHaveBeenCalledWith(
      `https://example.com/article#__read_frog_userscript_settings__=${SESSION_ID}`,
      { active: true, insert: true, setParent: true },
    )
  })

  it("does not fall back to page-level window.open", async () => {
    vi.stubGlobal("GM", {})
    vi.stubGlobal("GM_openInTab", undefined)
    const open = vi.spyOn(window, "open")

    await expect(openSettingsTab(SESSION_ID)).rejects.toThrow("GM.openInTab")
    expect(open).not.toHaveBeenCalled()
  })
})
