import { sha256 as sha256Hex } from "js-sha256"

export function sha256(...parts: string[]): Promise<string> {
  if (parts.length === 0) return Promise.reject(new Error("At least one hash part is required"))
  return Promise.resolve(sha256Hex(parts.join("\u001f")))
}
