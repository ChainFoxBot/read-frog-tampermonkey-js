import { TranslationService } from "@/translation/service"
import { TranslationCancelledError } from "@/translation/cancellation"
import { logger } from "@/utils/logger"

export class DocumentTitleTranslator {
  private observer: MutationObserver | null = null
  private sourceTitle = ""
  private translatedTitle = ""
  private translatingTitle = ""
  private revision = 0
  private stopped = true

  constructor(
    private readonly service: TranslationService,
    private readonly sessionId: string,
    private readonly signal: AbortSignal,
    private readonly doc: Document = document,
  ) {}

  start(): void {
    if (!this.stopped) return
    this.stopped = false
    this.sourceTitle = this.doc.title
    this.observe()
    void this.translateCurrentTitle()
  }

  stop(): void {
    if (this.stopped) return
    this.stopped = true
    this.revision += 1
    this.observer?.disconnect()
    this.observer = null
    if (this.translatedTitle && this.doc.title === this.translatedTitle) {
      this.doc.title = this.sourceTitle
    }
    this.translatedTitle = ""
    this.translatingTitle = ""
  }

  private observe(): void {
    this.observer = new MutationObserver(() => {
      if (this.stopped || this.doc.title === this.translatedTitle) return
      this.sourceTitle = this.doc.title
      void this.translateCurrentTitle()
    })
    this.observer.observe(this.doc.head, { childList: true, characterData: true, subtree: true })
  }

  private async translateCurrentTitle(): Promise<void> {
    const source = this.sourceTitle.trim()
    if (!source || source === this.translatingTitle || this.signal.aborted) return
    this.translatingTitle = source
    const revision = ++this.revision
    try {
      const translated = await this.service.translate(source, "plain", this.sessionId, this.signal)
      if (
        this.stopped ||
        this.signal.aborted ||
        revision !== this.revision ||
        this.sourceTitle.trim() !== source ||
        !translated
      ) return
      this.translatedTitle = translated
      this.doc.title = translated
    } catch (error) {
      if (!(error instanceof TranslationCancelledError) &&
        !(error instanceof Error && error.name === "AbortError")) {
        logger.warn("文档标题翻译失败", error)
      }
    } finally {
      if (this.translatingTitle === source) this.translatingTitle = ""
    }
  }
}
