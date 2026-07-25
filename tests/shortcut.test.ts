import { DEFAULT_CONFIG } from "@/config/defaults"
import { bindShortcuts, formatShortcut, shortcutFromKeyboardEvent } from "@/ui/shortcut"

describe("page shortcuts", () => {
  it("routes page and mode shortcuts and requires exact modifiers", () => {
    const config = structuredClone(DEFAULT_CONFIG)
    const onToggleTranslation = vi.fn()
    const onToggleMode = vi.fn()
    const unbind = bindShortcuts(config, { onToggleTranslation, onToggleMode })

    window.dispatchEvent(new KeyboardEvent("keydown", {
      code: "KeyT",
      key: "t",
      altKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    }))
    window.dispatchEvent(new KeyboardEvent("keydown", {
      code: "KeyM",
      key: "m",
      altKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    }))
    window.dispatchEvent(new KeyboardEvent("keydown", {
      code: "KeyT",
      key: "t",
      altKey: true,
      shiftKey: true,
      metaKey: true,
      bubbles: true,
    }))

    expect(onToggleTranslation).toHaveBeenCalledOnce()
    expect(onToggleMode).toHaveBeenCalledOnce()
    unbind()
  })

  it("ignores shortcuts in editable controls", () => {
    const input = document.createElement("input")
    document.body.append(input)
    const onToggleTranslation = vi.fn()
    const unbind = bindShortcuts(structuredClone(DEFAULT_CONFIG), {
      onToggleTranslation,
      onToggleMode: vi.fn(),
    })
    input.dispatchEvent(new KeyboardEvent("keydown", {
      code: "KeyT",
      key: "t",
      altKey: true,
      shiftKey: true,
      bubbles: true,
    }))

    expect(onToggleTranslation).not.toHaveBeenCalled()
    unbind()
  })

  it("records modifier shortcuts and formats Safari labels", () => {
    const shortcut = shortcutFromKeyboardEvent(new KeyboardEvent("keydown", {
      code: "KeyK",
      key: "k",
      altKey: true,
      metaKey: true,
    }))
    expect(shortcut).toMatchObject({ code: "KeyK", alt: true, meta: true })
    expect(shortcut && formatShortcut(shortcut)).toBe("Option+Command+K")
    expect(shortcutFromKeyboardEvent(new KeyboardEvent("keydown", {
      code: "KeyK",
      key: "k",
    }))).toBeNull()
  })
})
