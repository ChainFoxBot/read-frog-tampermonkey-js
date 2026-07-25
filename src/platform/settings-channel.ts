import type { LanguageDetectionResult } from "@/translation/language-detection"

const CHANNEL_PREFIX = "read-frog-settings:"

type SettingsMessage =
  | { type: "detect-language"; requestId: string }
  | { type: "detected-language"; requestId?: string; result: LanguageDetectionResult | null; error?: string }

interface SettingsChannelOptions {
  detectPageLanguage: () => Promise<LanguageDetectionResult>
  onDetectedLanguageChange: (
    listener: (result: LanguageDetectionResult | null) => void,
  ) => () => void
}

export interface SettingsChannel {
  detectPageLanguage: () => Promise<LanguageDetectionResult>
  onDetectedLanguageChange: (
    listener: (result: LanguageDetectionResult | null) => void,
  ) => () => void
  close: () => void
}

export function createSettingsChannel(
  sessionId: string,
  options?: SettingsChannelOptions,
): SettingsChannel {
  const channel = new BroadcastChannel(`${CHANNEL_PREFIX}${sessionId}`)
  const listeners = new Set<(result: LanguageDetectionResult | null) => void>()
  const pending = new Map<string, {
    resolve: (result: LanguageDetectionResult) => void
    reject: (error: Error) => void
    timer: number
  }>()
  const unsubscribeDetection = options?.onDetectedLanguageChange((result) => {
    channel.postMessage({ type: "detected-language", result } satisfies SettingsMessage)
  })

  channel.addEventListener("message", (event: MessageEvent<SettingsMessage>) => {
    const message = event.data
    if (message.type === "detect-language" && options) {
      void options.detectPageLanguage().then(
        (result) => channel.postMessage({
          type: "detected-language",
          requestId: message.requestId,
          result,
        } satisfies SettingsMessage),
        (error: unknown) => channel.postMessage({
          type: "detected-language",
          requestId: message.requestId,
          result: null,
          error: error instanceof Error ? error.message : String(error),
        } satisfies SettingsMessage),
      )
      return
    }
    if (message.type !== "detected-language") return
    for (const listener of listeners) listener(message.result)
    if (!message.requestId) return
    const request = pending.get(message.requestId)
    if (!request) return
    pending.delete(message.requestId)
    window.clearTimeout(request.timer)
    if (message.result) request.resolve(message.result)
    else request.reject(new Error(message.error ?? "页面语言检测失败"))
  })

  return {
    detectPageLanguage: () => {
      const requestId = crypto.randomUUID()
      return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          pending.delete(requestId)
          reject(new Error("无法连接原网页，请返回原网页后重新打开设置"))
        }, 5000)
        pending.set(requestId, { resolve, reject, timer })
        channel.postMessage({ type: "detect-language", requestId } satisfies SettingsMessage)
      })
    },
    onDetectedLanguageChange: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    close: () => {
      unsubscribeDetection?.()
      for (const request of pending.values()) {
        window.clearTimeout(request.timer)
        request.reject(new Error("设置连接已关闭"))
      }
      pending.clear()
      listeners.clear()
      channel.close()
    },
  }
}
