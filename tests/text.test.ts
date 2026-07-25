import { normalizeForComparison, prepareTranslationText } from "@/translation/text"

describe("translation text normalization", () => {
  it("removes invisible translation characters", () => {
    expect(prepareTranslationText(" \u200bhello\ufeff ")).toBe("hello")
  })

  it("folds cosmetic differences only for equality comparison", () => {
    expect(normalizeForComparison("“Hello”\u00a0world")).toBe('"hello" world')
  })
})
