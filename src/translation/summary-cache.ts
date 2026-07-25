import { loadSummaryCache, saveSummaryCache } from "@/platform/storage"

interface SummaryEntry {
  value: string
  accessedAt: number
}

type SerializedSummaryCache = Record<string, SummaryEntry>

export class SummaryCache {
  private readonly entries = new Map<string, SummaryEntry>()
  private loaded = false

  constructor(private readonly maxEntries = 100) {}

  async get(key: string): Promise<string | undefined> {
    await this.ensureLoaded()
    const entry = this.entries.get(key)
    if (!entry) return undefined
    entry.accessedAt = Date.now()
    return entry.value
  }

  async set(key: string, value: string): Promise<void> {
    await this.ensureLoaded()
    this.entries.set(key, { value, accessedAt: Date.now() })
    this.prune()
    await saveSummaryCache(Object.fromEntries(this.entries))
  }

  clearMemory(): void {
    this.entries.clear()
    this.loaded = true
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return
    const stored = await loadSummaryCache<SerializedSummaryCache>({})
    for (const [key, entry] of Object.entries(stored)) {
      if (typeof entry?.value === "string" && typeof entry.accessedAt === "number") {
        this.entries.set(key, entry)
      }
    }
    this.prune()
    this.loaded = true
  }

  private prune(): void {
    if (this.entries.size <= this.maxEntries) return
    const oldest = [...this.entries.entries()].sort((a, b) => a[1].accessedAt - b[1].accessedAt)
    for (const [key] of oldest.slice(0, this.entries.size - this.maxEntries)) {
      this.entries.delete(key)
    }
  }
}
