export class TranslationCancelledError extends Error {
  constructor() {
    super("翻译已取消")
    this.name = "TranslationCancelledError"
  }
}

export function isTranslationCancelledError(error: unknown): boolean {
  return error instanceof Error && error.name === "TranslationCancelledError"
}
