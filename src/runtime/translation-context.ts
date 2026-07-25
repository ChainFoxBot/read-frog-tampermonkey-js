import type { TranslationTextFormat } from "@/config/types"
import type { TranslationService } from "@/translation/service"

let activeService: TranslationService | null = null
let activeSessionId: string | null = null
let activeSignal: AbortSignal | null = null

export function setTranslationRuntime(
  service: TranslationService,
  sessionId: string,
  signal: AbortSignal,
): void {
  activeService = service
  activeSessionId = sessionId
  activeSignal = signal
}

export function clearTranslationRuntime(sessionId: string): void {
  if (activeSessionId !== sessionId) return
  activeService = null
  activeSessionId = null
  activeSignal = null
}

export async function translateWithActiveRuntime(
  text: string,
  format: TranslationTextFormat,
): Promise<string> {
  if (!activeService || !activeSessionId || !activeSignal) {
    throw new Error("翻译会话未启动")
  }
  return await activeService.translate(text, format, activeSessionId, activeSignal)
}
