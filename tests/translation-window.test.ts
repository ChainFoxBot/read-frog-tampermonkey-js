import {
  selectTranslationWindow,
  translationCharacterCount,
  visibleTranslationCharacterCount,
  type TranslationWindowCandidate,
} from "@/runtime/translation-window"

function candidate(
  value: string,
  overrides: Partial<TranslationWindowCandidate<string>> = {},
): TranslationWindowCandidate<string> {
  return {
    value,
    characters: 10,
    visibleCharacters: 0,
    visible: false,
    eligible: true,
    mainContent: false,
    distance: 0,
    order: 0,
    state: "pending",
    ...overrides,
  }
}

describe("translation window selection", () => {
  it("uses twice the visible character count as the admission budget", () => {
    const selection = selectTranslationWindow([
      candidate("visible", { visible: true, visibleCharacters: 100, characters: 100 }),
      candidate("nearby", { characters: 100, order: 1 }),
      candidate("outside-budget", { characters: 1, order: 2 }),
    ])

    expect(selection.visibleCharacters).toBe(100)
    expect(selection.budgetCharacters).toBe(200)
    expect(selection.candidates.map(({ value }) => value)).toEqual(["visible", "nearby"])
  })

  it("prioritizes visible, main content, length, distance, then document order", () => {
    const selection = selectTranslationWindow([
      candidate("later", { characters: 20, distance: 5, order: 2 }),
      candidate("main-short", { characters: 10, mainContent: true, order: 1 }),
      candidate("main-long", { characters: 20, mainContent: true, order: 3 }),
      candidate("visible", {
        characters: 100,
        visibleCharacters: 100,
        visible: true,
        order: 4,
      }),
      candidate("nearer", { characters: 20, distance: 1, order: 5 }),
    ])

    expect(selection.candidates.map(({ value }) => value)).toEqual([
      "visible",
      "main-long",
      "main-short",
      "nearer",
      "later",
    ])
  })

  it("keeps visible candidates even when one exceeds the calculated budget", () => {
    const selection = selectTranslationWindow([
      candidate("visible-small", { visible: true, visibleCharacters: 10, characters: 10 }),
      candidate("visible-large", {
        visible: true,
        visibleCharacters: 100,
        characters: 100,
        order: 1,
      }),
    ])

    expect(selection.budgetCharacters).toBe(220)
    expect(selection.candidates.map(({ value }) => value)).toEqual([
      "visible-large",
      "visible-small",
    ])
  })

  it("counts running and in-window settled work against the budget", () => {
    const selection = selectTranslationWindow([
      candidate("visible", { visible: true, visibleCharacters: 50, characters: 50 }),
      candidate("running", { characters: 60, state: "running" }),
      candidate("next", { characters: 40, order: 1 }),
      candidate("settled", { characters: 50, state: "settled", order: 2 }),
      candidate("settled-outside", {
        characters: 50,
        state: "settled",
        eligible: false,
        order: 3,
      }),
    ])

    expect(selection.candidates.map(({ value }) => value)).toEqual(["visible"])
  })

  it("estimates only the visible share of a cross-viewport element", () => {
    expect(visibleTranslationCharacterCount(1000, 0.2, true)).toBe(200)
    expect(visibleTranslationCharacterCount(1000, 0.2, false)).toBe(0)
  })

  it("normalizes whitespace when counting source characters", () => {
    expect(translationCharacterCount("  Hello   world\nagain  ")).toBe(17)
  })
})
