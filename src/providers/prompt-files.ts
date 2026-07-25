import type { TranslatePromptConfig } from "@/config/types"

export type PromptFileEntry = Omit<TranslatePromptConfig, "id">
type LegacyPromptFileEntry = Omit<PromptFileEntry, "systemPrompt"> & { systemPrompt?: string }

function isPromptEntry(value: unknown): value is LegacyPromptFileEntry {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const entry = value as Record<string, unknown>
  return typeof entry.name === "string" &&
    (entry.systemPrompt === undefined || typeof entry.systemPrompt === "string") &&
    typeof entry.prompt === "string" &&
    entry.name.trim().length > 0 &&
    entry.prompt.trim().length > 0
}

export function serializePrompts(prompts: TranslatePromptConfig[]): string {
  return JSON.stringify(prompts.map((prompt) => ({
    name: prompt.name,
    systemPrompt: prompt.systemPrompt,
    prompt: prompt.prompt,
  })), null, 2)
}

export function parsePrompts(json: string): TranslatePromptConfig[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error("提示词文件不是有效的 JSON")
  }
  if (!Array.isArray(parsed) || parsed.length > 100 || !parsed.every(isPromptEntry)) {
    throw new Error("提示词文件格式无效")
  }
  return parsed.map((prompt) => ({
    ...prompt,
    id: crypto.randomUUID(),
    systemPrompt: prompt.systemPrompt ?? "",
  }))
}
