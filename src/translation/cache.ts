import { clearCacheValue, loadCacheValue, saveCacheValue } from "@/platform/storage"

interface CacheEntry {
  value: string
  accessedAt: number
}

type SerializedCache = Record<string, CacheEntry>

export class TranslationCache {
  private entries = new Map<string, CacheEntry>()
  private loaded = false
  private saveTimer: number | undefined

  constructor(private readonly maxEntries = 1000) {}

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
    this.scheduleSave()
  }

  async clear(): Promise<void> {
    this.entries.clear()
    this.loaded = true
    if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer)
    this.saveTimer = undefined
    await clearCacheValue()
  }

  async flush(): Promise<void> {
    await this.ensureLoaded()
    if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer)
    this.saveTimer = undefined
    await this.persist()
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return
    const stored = await loadCacheValue<SerializedCache>({})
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
    for (const [key] of oldest.slice(0, this.entries.size - this.maxEntries)) this.entries.delete(key)
  }

  private scheduleSave(): void {
    if (this.saveTimer !== undefined) window.clearTimeout(this.saveTimer)
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = undefined
      void this.persist()
    }, 500)
  }

  private async persist(): Promise<void> {
    await saveCacheValue(Object.fromEntries(this.entries))
  }
}
