import { isSelectedProviderConfigured } from "@/config/providers"
import type { Config } from "@/config/types"
import { CONTENT_WRAPPER_CLASS, PARAGRAPH_ATTRIBUTE } from "@/utils/constants/dom-labels"
import { isHTMLElement } from "@/utils/host/dom/filter"
import {
  extractTextContent,
  walkAndLabelElement,
  walkAndLabelElementChunked,
} from "@/utils/host/dom/traversal"
import {
  findStaleBilingualLayoutSource,
  findStaleTranslationOnlyAnchor,
  wasCharacterDataChangeExtensionDriven,
  wasNodeRemovedByExtension,
} from "@/utils/host/translate/core/translation-state"
import {
  removeAllTranslatedWrapperNodes,
  translateNodes,
  translateNodesBilingualMode,
  translateWalkedElement,
} from "@/utils/host/translate/node-manipulation"
import {
  ensurePresetStyles,
  ensureSiteRuleCSS,
  removeSiteRuleCSS,
} from "@/utils/host/translate/ui/style-injector"
import { getEffectiveSiteRule } from "@/utils/site-rules/effective"
import { TranslationCancelledError } from "@/translation/cancellation"
import { TranslationService } from "@/translation/service"
import type { LanguageDetectionResult } from "@/translation/language-detection"
import { clearTranslationRuntime, setTranslationRuntime } from "@/runtime/translation-context"
import { DocumentTitleTranslator } from "@/runtime/document-title"
import { createWorkPacer } from "@/utils/scheduler"
import { logger } from "@/utils/logger"
import {
  distanceFromViewport,
  selectTranslationWindow,
  translationCharacterCount,
  visibleTranslationCharacterCount,
  type TranslationWindowCandidate,
} from "@/runtime/translation-window"

const GIANT_PARAGRAPH_MAX_SPLIT_DEPTH = 3
const GIANT_PARAGRAPH_MIN_HEIGHT = 1200
const GIANT_PARAGRAPH_VIEWPORT_MULTIPLIER = 3
const TRANSLATION_WORKERS = 4
const VIEWPORT_THRESHOLDS = Array.from({ length: 11 }, (_, index) => index / 10)

interface PageTranslationStats {
  discovered: number
  started: number
  settled: number
  failed: number
  reportedComplete: boolean
}

interface ParagraphCandidate extends TranslationWindowCandidate<HTMLElement> {
  value: HTMLElement
  viewportRatio: number
  staleSources: Set<HTMLElement>
}

export type PageTranslationState = "idle" | "starting" | "active" | "stopping" | "error"

export class PageTranslationManager {
  private active = false
  private sessionId: string | null = null
  private walkId: string | null = null
  private sessionController: AbortController | null = null
  private viewportObserver: IntersectionObserver | null = null
  private preloadObserver: IntersectionObserver | null = null
  private mutationObservers: MutationObserver[] = []
  private observedMutationRoots = new WeakSet<Node>()
  private initialWalk: Promise<void> | null = null
  private observedParagraphs = new WeakSet<HTMLElement>()
  private paragraphCandidates = new Map<HTMLElement, ParagraphCandidate>()
  private translationWindow: HTMLElement[] = []
  private candidateOrder = 0
  private activeParagraphWorkers = 0
  private translationStats: PageTranslationStats = this.emptyTranslationStats()
  private refreshingSources = new WeakSet<HTMLElement>()
  private readonly service: TranslationService
  private config: Config
  private state: PageTranslationState = "idle"
  private stateListener: ((state: PageTranslationState) => void) | undefined
  private titleTranslator: DocumentTitleTranslator | null = null

  constructor(config: Config, service: TranslationService) {
    this.config = config
    this.service = service
  }

  onStateChange(listener: (state: PageTranslationState) => void): () => void {
    this.stateListener = listener
    listener(this.state)
    return () => {
      if (this.stateListener === listener) this.stateListener = undefined
    }
  }

  get isActive(): boolean {
    return this.active
  }

  detectPageLanguage(signal?: AbortSignal): Promise<LanguageDetectionResult> {
    return this.service.detectPageLanguage(document, signal)
  }

  onDetectedLanguageChange(
    listener: (result: LanguageDetectionResult | null) => void,
  ): () => void {
    return this.service.onDetectedLanguageChange(listener)
  }

  updateConfig(config: Config): void {
    this.config = config
    this.service.updateConfig(config)
  }

  async start(): Promise<void> {
    if (this.active) return
    this.assertProviderConfigured()
    this.setState("starting")
    this.observedParagraphs = new WeakSet<HTMLElement>()
    this.paragraphCandidates = new Map<HTMLElement, ParagraphCandidate>()
    this.translationWindow = []
    this.candidateOrder = 0
    this.activeParagraphWorkers = 0
    this.translationStats = this.emptyTranslationStats()
    this.refreshingSources = new WeakSet<HTMLElement>()
    this.observedMutationRoots = new WeakSet<Node>()

    const sessionId = crypto.randomUUID()
    const walkId = crypto.randomUUID()
    const controller = new AbortController()
    this.active = true
    this.sessionId = sessionId
    this.walkId = walkId
    this.sessionController = controller
    setTranslationRuntime(this.service, sessionId, controller.signal)
    if (this.config.translate.page.translateDocumentTitle) {
      this.titleTranslator = new DocumentTitleTranslator(
        this.service,
        sessionId,
        controller.signal,
      )
      this.titleTranslator.start()
    }
    ensurePresetStyles(document)
    const siteRule = getEffectiveSiteRule(this.config, window.location.href)
    if (siteRule.injectedCss) ensureSiteRuleCSS(document, siteRule.injectedCss)

    this.viewportObserver = new IntersectionObserver(
      (entries) => {
        this.updateCandidateIntersections(entries, "visible", walkId)
      },
      { root: null, rootMargin: "0px", threshold: VIEWPORT_THRESHOLDS },
    )
    this.preloadObserver = new IntersectionObserver(
      (entries) => {
        this.updateCandidateIntersections(entries, "eligible", walkId)
      },
      {
        root: null,
        rootMargin: `${this.config.translate.page.preload.margin}px`,
        threshold: this.config.translate.page.preload.threshold,
      },
    )
    this.observeMutations(document.body, sessionId, walkId)

    const initialWalk = walkAndLabelElementChunked(document.body, walkId, this.config, {
      shouldContinue: () => this.active && this.walkId === walkId,
    }).then(() => {
      if (!this.active || this.walkId !== walkId) return
      this.observeParagraphs(document.body, walkId, 0)
      logger.info("页面翻译扫描完成", { paragraphs: this.translationStats.discovered })
    })
    this.initialWalk = initialWalk
    try {
      await initialWalk
      if (this.active && this.sessionId === sessionId) this.setState("active")
    } catch (error) {
      this.setState("error")
      this.stop()
      throw error
    } finally {
      if (this.initialWalk === initialWalk) this.initialWalk = null
    }
  }

  stop(): void {
    if (!this.active) return
    this.setState("stopping")
    const sessionId = this.sessionId
    this.active = false
    this.titleTranslator?.stop()
    this.titleTranslator = null
    this.sessionId = null
    this.walkId = null
    this.sessionController?.abort(new TranslationCancelledError())
    this.sessionController = null
    if (sessionId) clearTranslationRuntime(sessionId)
    this.viewportObserver?.disconnect()
    this.viewportObserver = null
    this.preloadObserver?.disconnect()
    this.preloadObserver = null
    this.paragraphCandidates.clear()
    this.translationWindow = []
    this.activeParagraphWorkers = 0
    for (const observer of this.mutationObservers) observer.disconnect()
    this.mutationObservers = []
    this.observedMutationRoots = new WeakSet<Node>()
    this.initialWalk = null
    this.service.cancelAll()
    removeAllTranslatedWrapperNodes()
    removeSiteRuleCSS(document)
    this.setState("idle")
  }

  private setState(state: PageTranslationState): void {
    this.state = state
    this.stateListener?.(state)
  }

  async toggle(): Promise<void> {
    if (this.active) this.stop()
    else await this.start()
  }

  async restart(): Promise<void> {
    this.stop()
    await this.start()
  }

  private assertProviderConfigured(): void {
    if (!isSelectedProviderConfigured(this.config)) {
      throw new Error("请先在设置中配置翻译服务")
    }
  }

  private observeParagraphs(container: HTMLElement, walkId: string, depth: number): void {
    if (!this.viewportObserver || !this.preloadObserver || !this.active || this.walkId !== walkId) return
    const paragraphs = this.collectParagraphsDeep(container)
    for (const paragraph of paragraphs) {
      const parentParagraph = paragraph.parentElement?.closest(`[${PARAGRAPH_ATTRIBUTE}]`)
      if (parentParagraph && container.contains(parentParagraph)) continue
      this.observeParagraphUnit(paragraph, walkId, depth)
    }
    this.rebuildTranslationWindow(walkId)
  }

  private observeParagraphUnit(element: HTMLElement, walkId: string, depth: number): void {
    if (!this.viewportObserver || !this.preloadObserver || this.observedParagraphs.has(element)) return
    const maxHeight =
      Math.max(window.innerHeight, GIANT_PARAGRAPH_MIN_HEIGHT) * GIANT_PARAGRAPH_VIEWPORT_MULTIPLIER
    if (
      depth >= GIANT_PARAGRAPH_MAX_SPLIT_DEPTH ||
      element.getBoundingClientRect().height <= maxHeight
    ) {
      this.observeParagraphCandidate(element)
      return
    }
    const nested = [...element.querySelectorAll<HTMLElement>(`[${PARAGRAPH_ATTRIBUTE}]`)].filter(
      (paragraph) => paragraph.parentElement?.closest(`[${PARAGRAPH_ATTRIBUTE}]`) === element,
    )
    if (nested.length === 0) {
      this.observeParagraphCandidate(element)
      return
    }
    for (const paragraph of nested) this.observeParagraphUnit(paragraph, walkId, depth + 1)
  }

  private observeParagraphCandidate(element: HTMLElement): void {
    if (
      this.observedParagraphs.has(element) ||
      !this.viewportObserver ||
      !this.preloadObserver
    ) return
    this.observedParagraphs.add(element)
    const rect = element.getBoundingClientRect()
    this.paragraphCandidates.set(element, {
      value: element,
      characters: translationCharacterCount(extractTextContent(element, this.config)),
      visibleCharacters: 0,
      visible: false,
      eligible: false,
      mainContent: element.closest("main, article, [role=main]") !== null,
      distance: distanceFromViewport(rect, window.innerHeight),
      order: this.candidateOrder++,
      state: "pending",
      viewportRatio: 0,
      staleSources: new Set(),
    })
    this.translationStats.discovered += 1
    this.translationStats.reportedComplete = false
    this.viewportObserver.observe(element)
    this.preloadObserver.observe(element)
  }

  private updateCandidateIntersections(
    entries: IntersectionObserverEntry[],
    field: "visible" | "eligible",
    walkId: string,
  ): void {
    if (!this.active || this.walkId !== walkId) return
    for (const entry of entries) {
      if (!isHTMLElement(entry.target)) continue
      const candidate = this.paragraphCandidates.get(entry.target)
      if (!candidate) continue
      candidate[field] = entry.isIntersecting
      if (field === "visible") {
        candidate.viewportRatio = entry.isIntersecting ? entry.intersectionRatio : 0
        candidate.visibleCharacters = visibleTranslationCharacterCount(
          candidate.characters,
          candidate.viewportRatio,
          entry.isIntersecting,
        )
      }
      candidate.distance = distanceFromViewport(entry.boundingClientRect, window.innerHeight)
    }
    this.rebuildTranslationWindow(walkId)
  }

  private rebuildTranslationWindow(walkId: string): void {
    if (!this.active || this.walkId !== walkId) return
    for (const [paragraph] of this.paragraphCandidates) {
      if (paragraph.isConnected) continue
      this.viewportObserver?.unobserve(paragraph)
      this.preloadObserver?.unobserve(paragraph)
      this.paragraphCandidates.delete(paragraph)
    }
    const selection = selectTranslationWindow([...this.paragraphCandidates.values()])
    this.translationWindow = selection.candidates.map((candidate) => candidate.value)
    if (this.translationWindow.length > 0) this.translationStats.reportedComplete = false
    this.drainParagraphQueue(walkId)
  }

  private drainParagraphQueue(walkId: string): void {
    if (!this.active || this.walkId !== walkId) return
    while (this.activeParagraphWorkers < TRANSLATION_WORKERS) {
      const paragraph = this.translationWindow.shift()
      if (!paragraph) break
      const candidate = this.paragraphCandidates.get(paragraph)
      if (!candidate || candidate.state !== "pending" || !paragraph.isConnected) continue
      candidate.state = "running"
      const staleSources = [...candidate.staleSources]
      candidate.staleSources.clear()
      this.translationStats.started += 1
      this.activeParagraphWorkers += 1
      const pacer = createWorkPacer()
      const translation = staleSources.length > 0
        ? Promise.all(staleSources.map((source) => this.retranslateSource(source, walkId)))
        : translateWalkedElement(
            paragraph,
            walkId,
            this.config,
            false,
            pacer,
            () => this.active && this.walkId === walkId,
          )
      void translation.catch((error) => {
        if (this.isExpectedCancellation(error)) return
        if (this.walkId === walkId) this.translationStats.failed += 1
        logger.warn("段落翻译失败", error)
      }).finally(() => {
        if (!this.active || this.walkId !== walkId) return
        candidate.state = candidate.staleSources.size > 0 ? "pending" : "settled"
        this.activeParagraphWorkers -= 1
        this.translationStats.settled += 1
        this.rebuildTranslationWindow(walkId)
        this.reportTranslationProgress()
      })
    }
  }

  private reportTranslationProgress(): void {
    const stats = this.translationStats
    if (
      stats.reportedComplete ||
      this.activeParagraphWorkers !== 0 ||
      this.translationWindow.length !== 0
    ) return
    stats.reportedComplete = true
    logger.info("当前翻译窗口处理完成", {
      discovered: stats.discovered,
      translated: stats.settled,
      failed: stats.failed,
    })
  }

  private emptyTranslationStats(): PageTranslationStats {
    return { discovered: 0, started: 0, settled: 0, failed: 0, reportedComplete: false }
  }

  private collectParagraphsDeep(container: HTMLElement): HTMLElement[] {
    const result: HTMLElement[] = []
    const visit = (element: HTMLElement) => {
      if (element.hasAttribute(PARAGRAPH_ATTRIBUTE)) result.push(element)
      if (element.shadowRoot) {
        for (const child of element.shadowRoot.children) if (isHTMLElement(child)) visit(child)
      }
      for (const child of element.children) if (isHTMLElement(child)) visit(child)
    }
    visit(container)
    return result
  }

  private observeMutations(root: Node, sessionId: string, walkId: string): void {
    if (this.observedMutationRoots.has(root)) return
    this.observedMutationRoots.add(root)
    const observer = new MutationObserver((records) => {
      if (!this.active || this.sessionId !== sessionId || this.walkId !== walkId) return
      if (this.initialWalk) {
        void this.initialWalk.then(() => this.handleMutations(records, sessionId, walkId))
      } else {
        void this.handleMutations(records, sessionId, walkId)
      }
    })
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["style", "class", "hidden", "aria-hidden"],
    })
    this.mutationObservers.push(observer)
    if (isHTMLElement(root)) this.observeShadowRoots(root, sessionId, walkId)
  }

  private observeShadowRoots(element: HTMLElement, sessionId: string, walkId: string): void {
    if (element.shadowRoot) {
      this.observeMutations(element.shadowRoot, sessionId, walkId)
      for (const child of element.shadowRoot.children) {
        if (isHTMLElement(child)) this.observeShadowRoots(child, sessionId, walkId)
      }
    }
    for (const child of element.children) {
      if (isHTMLElement(child)) this.observeShadowRoots(child, sessionId, walkId)
    }
  }

  private handleMutations(
    records: MutationRecord[],
    sessionId: string,
    walkId: string,
  ): void {
    if (!this.active || this.sessionId !== sessionId || this.walkId !== walkId) return
    const roots = new Set<HTMLElement>()
    const staleSources = new Set<HTMLElement>()
    for (const record of records) {
      if (this.isSelfInflictedMutation(record)) continue
      const staleBilingual = findStaleBilingualLayoutSource(record.target)
      const staleTranslationOnly = findStaleTranslationOnlyAnchor(record.target)
      if (staleBilingual) staleSources.add(staleBilingual)
      if (staleTranslationOnly) staleSources.add(staleTranslationOnly)

      const target = isHTMLElement(record.target) ? record.target : record.target.parentElement
      if (
        !target ||
        target.closest(`.${CONTENT_WRAPPER_CLASS}`) ||
        target.closest(".notranslate")
      ) continue
      if (record.type === "childList") {
        for (const node of record.addedNodes) {
          if (!isHTMLElement(node)) continue
          roots.add(node)
          this.observeShadowRoots(node, sessionId, walkId)
        }
      } else if (record.type === "characterData") {
        const paragraph = target.closest<HTMLElement>(`[${PARAGRAPH_ATTRIBUTE}]`)
        if (paragraph) roots.add(paragraph)
      } else if (record.type === "attributes") {
        roots.add(target)
      }
    }
    for (const root of roots) {
      if (!root.isConnected || root.closest(`.${CONTENT_WRAPPER_CLASS}`)) continue
      walkAndLabelElement(root, walkId, this.config)
      this.observeParagraphs(root, walkId, 0)
      const candidate = this.findParagraphCandidate(root)
      if (candidate) this.refreshParagraphCandidate(candidate)
    }
    for (const source of staleSources) {
      const candidate = this.findParagraphCandidate(source)
      if (!candidate) continue
      candidate.staleSources.add(source)
      this.refreshParagraphCandidate(candidate)
      if (candidate.state !== "running") candidate.state = "pending"
    }
    this.rebuildTranslationWindow(walkId)
  }

  private isSelfInflictedMutation(record: MutationRecord): boolean {
    if (
      record.type === "characterData" &&
      wasCharacterDataChangeExtensionDriven(record.target)
    ) return true
    if (record.type !== "childList") return false
    const changedNodes = [...record.addedNodes, ...record.removedNodes]
    return changedNodes.length > 0 && changedNodes.every((node) => {
      if (!isHTMLElement(node)) return false
      if (record.removedNodes.length > 0 && !wasNodeRemovedByExtension(node)) return false
      return node.classList.contains(CONTENT_WRAPPER_CLASS)
    })
  }

  private findParagraphCandidate(source: HTMLElement): ParagraphCandidate | undefined {
    let paragraph: HTMLElement | null = source.matches(`[${PARAGRAPH_ATTRIBUTE}]`)
      ? source
      : source.closest<HTMLElement>(`[${PARAGRAPH_ATTRIBUTE}]`)
    while (paragraph) {
      const candidate = this.paragraphCandidates.get(paragraph)
      if (candidate) return candidate
      paragraph = paragraph.parentElement?.closest<HTMLElement>(`[${PARAGRAPH_ATTRIBUTE}]`) ?? null
    }
    return undefined
  }

  private refreshParagraphCandidate(candidate: ParagraphCandidate): void {
    candidate.characters = translationCharacterCount(extractTextContent(candidate.value, this.config))
    candidate.mainContent = candidate.value.closest("main, article, [role=main]") !== null
    candidate.visibleCharacters = visibleTranslationCharacterCount(
      candidate.characters,
      candidate.viewportRatio,
      candidate.visible,
    )
  }

  private async retranslateSource(
    source: HTMLElement,
    walkId: string,
  ): Promise<void> {
    if (
      !this.active ||
      this.walkId !== walkId ||
      !source.isConnected ||
      this.refreshingSources.has(source)
    ) return
    this.refreshingSources.add(source)
    try {
      if (this.config.translate.mode === "translationOnly") {
        await translateNodes([source], walkId, false, this.config)
      } else {
        walkAndLabelElement(source, walkId, this.config)
        await translateNodesBilingualMode([source], walkId, this.config)
      }
    } finally {
      this.refreshingSources.delete(source)
    }
  }

  private isExpectedCancellation(error: unknown): boolean {
    return error instanceof TranslationCancelledError ||
      (error instanceof Error && (error.name === "AbortError" || error.name === "TranslationCancelledError"))
  }
}
