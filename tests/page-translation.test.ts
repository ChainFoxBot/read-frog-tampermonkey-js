import { DEFAULT_CONFIG } from "@/config/defaults"
import type { Config } from "@/config/types"
import { PageTranslationManager } from "@/runtime/page-translation"
import { TranslationService } from "@/translation/service"
import { PARAGRAPH_ATTRIBUTE } from "@/utils/constants/dom-labels"
import { BUILT_IN_SITE_RULES } from "@/site-rules/built-in"
import { getEffectiveSiteRule } from "@/utils/site-rules/effective"

class FakeIntersectionObserver implements IntersectionObserver {
  readonly root = null
  readonly rootMargin: string
  readonly thresholds: number[]
  readonly observed = new Set<Element>()

  constructor(
    readonly callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.rootMargin = options?.rootMargin ?? "0px"
    this.thresholds = Array.isArray(options?.threshold)
      ? [...options.threshold]
      : [options?.threshold ?? 0]
  }

  disconnect(): void {
    this.observed.clear()
  }

  observe(target: Element): void {
    this.observed.add(target)
  }

  takeRecords(): IntersectionObserverEntry[] {
    return []
  }

  unobserve(target: Element): void {
    this.observed.delete(target)
  }
}

function configuredConfig(): Config {
  return {
    ...DEFAULT_CONFIG,
    providers: DEFAULT_CONFIG.providers.map((provider) =>
      provider.id === DEFAULT_CONFIG.selectedProviderId
        ? { ...provider, apiKey: "test-key", model: "test-model" }
        : provider,
    ),
  }
}

async function settleMutations(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.resolve()
}

function emitIntersections(
  observer: FakeIntersectionObserver,
  targets: Element[],
  isIntersecting: boolean,
): void {
  const entries = targets.map((target): IntersectionObserverEntry => ({
    target,
    isIntersecting,
    boundingClientRect: target.getBoundingClientRect(),
    intersectionRatio: isIntersecting ? 1 : 0,
    intersectionRect: target.getBoundingClientRect(),
    rootBounds: null,
    time: performance.now(),
  }))
  observer.callback(entries, observer)
}

describe("page translation manager", () => {
  let observers: FakeIntersectionObserver[]

  beforeEach(() => {
    document.body.innerHTML = ""
    observers = []
    vi.stubGlobal(
      "IntersectionObserver",
      class extends FakeIntersectionObserver {
        constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          super(callback, options)
          observers.push(this)
        }
      },
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("observes initial and dynamically added paragraphs", async () => {
    const initial = document.createElement("p")
    initial.textContent = "Initial paragraph"
    document.body.append(initial)
    const config = configuredConfig()
    const manager = new PageTranslationManager(config, new TranslationService(config))

    await manager.start()
    expect(initial.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(true)
    expect(observers[0]?.observed.has(initial)).toBe(true)
    expect(observers[1]?.observed.has(initial)).toBe(true)

    const dynamic = document.createElement("p")
    dynamic.textContent = "Dynamic paragraph"
    document.body.append(dynamic)
    await settleMutations()

    expect(dynamic.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(true)
    expect(observers[0]?.observed.has(dynamic)).toBe(true)
    expect(observers[1]?.observed.has(dynamic)).toBe(true)
    manager.stop()
    expect(observers[0]?.observed.size).toBe(0)
    expect(observers[1]?.observed.size).toBe(0)
  })

  it("registers a large initial candidate set with one window rebuild", async () => {
    for (let index = 0; index < 100; index += 1) {
      const paragraph = document.createElement("p")
      paragraph.textContent = `Paragraph ${index} is discovered without rebuilding the window per candidate.`
      document.body.append(paragraph)
    }
    const config = configuredConfig()
    config.translate.page.translateDocumentTitle = false
    const manager = new PageTranslationManager(config, new TranslationService(config))
    const rebuild = vi.spyOn(
      manager as unknown as { rebuildTranslationWindow: (walkId: string) => void },
      "rebuildTranslationWindow",
    )

    await manager.start()

    expect(rebuild).toHaveBeenCalledOnce()
    expect(observers[0]?.thresholds).toHaveLength(11)
    manager.stop()
  })

  it("translates only the visible-character window and replenishes it after scrolling", async () => {
    const paragraphs = Array.from({ length: 8 }, (_, index) => {
      const paragraph = document.createElement("p")
      paragraph.textContent = `Paragraph ${index + 1} has the same source length for window budgeting.`
      document.body.append(paragraph)
      return paragraph
    })
    const config = configuredConfig()
    config.translate.page.enableTargetLanguageSkip = false
    config.translate.page.translateDocumentTitle = false
    const service = new TranslationService(config)
    const translate = vi.spyOn(service, "translate").mockImplementation((text) => Promise.resolve(`译文：${text}`))
    const manager = new PageTranslationManager(config, service)

    await manager.start()
    const viewportObserver = observers[0]
    const preloadObserver = observers[1]
    emitIntersections(preloadObserver, paragraphs, true)
    expect(translate).not.toHaveBeenCalled()

    emitIntersections(viewportObserver, paragraphs.slice(0, 2), true)
    await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(4))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(translate).toHaveBeenCalledTimes(4)

    emitIntersections(viewportObserver, paragraphs.slice(0, 2), false)
    emitIntersections(preloadObserver, paragraphs.slice(0, 4), false)
    emitIntersections(viewportObserver, paragraphs.slice(4, 6), true)
    await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(8))
    manager.stop()
  })

  it("defers a changed translated paragraph until it re-enters the window", async () => {
    const paragraph = document.createElement("p")
    const sourceNode = document.createTextNode("Initial source paragraph is visible and translated once.")
    paragraph.append(sourceNode)
    document.body.append(paragraph)
    const config = configuredConfig()
    config.translate.page.enableTargetLanguageSkip = false
    config.translate.page.translateDocumentTitle = false
    const service = new TranslationService(config)
    const translate = vi.spyOn(service, "translate").mockImplementation((text) => Promise.resolve(`译文：${text}`))
    const manager = new PageTranslationManager(config, service)

    await manager.start()
    emitIntersections(observers[1], [paragraph], true)
    emitIntersections(observers[0], [paragraph], true)
    await vi.waitFor(() => expect(translate).toHaveBeenCalledOnce())

    emitIntersections(observers[0], [paragraph], false)
    emitIntersections(observers[1], [paragraph], false)
    sourceNode.textContent = "Changed source paragraph remains deferred while outside the preload window."
    await settleMutations()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(translate).toHaveBeenCalledOnce()

    emitIntersections(observers[1], [paragraph], true)
    emitIntersections(observers[0], [paragraph], true)
    await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(2))
    expect(translate.mock.calls[1]?.[0]).toContain("Changed source paragraph")
    manager.stop()
  })

  it("prioritizes main content over an equally sized menu item", async () => {
    const menu = document.createElement("nav")
    const menuItem = document.createElement("p")
    menuItem.textContent = "m".repeat(80)
    menu.append(menuItem)
    const visible = document.createElement("p")
    visible.textContent = "v".repeat(80)
    const article = document.createElement("article")
    const articleParagraph = document.createElement("p")
    articleParagraph.textContent = "a".repeat(80)
    article.append(articleParagraph)
    document.body.append(menu, visible, article)
    const menuText = menuItem.textContent
    const visibleText = visible.textContent
    const articleText = articleParagraph.textContent
    const config = configuredConfig()
    config.translate.page.enableTargetLanguageSkip = false
    config.translate.page.translateDocumentTitle = false
    const service = new TranslationService(config)
    const translate = vi.spyOn(service, "translate").mockImplementation((text) => Promise.resolve(`译文：${text}`))
    const manager = new PageTranslationManager(config, service)

    await manager.start()
    emitIntersections(observers[1], [menuItem, visible, articleParagraph], true)
    emitIntersections(observers[0], [visible], true)

    await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(2))
    const translatedTexts = translate.mock.calls.map(([text]) => text)
    expect(translatedTexts).toContain(visibleText)
    expect(translatedTexts).toContain(articleText)
    expect(translatedTexts).not.toContain(menuText)
    manager.stop()
  })

  it("injects and removes effective site-rule CSS with the session", async () => {
    const testRule = {
      id: "test-example-css",
      matches: "example.com",
      injectedCss: ".fixture-rule { display: block; }",
    }
    BUILT_IN_SITE_RULES.push(testRule)
    try {
      const paragraph = document.createElement("p")
      paragraph.textContent = "Example content"
      document.body.append(paragraph)
      const config = configuredConfig()
      const rule = getEffectiveSiteRule(config, window.location.href)
      expect(rule.injectedCss).toContain(testRule.injectedCss)
      const manager = new PageTranslationManager(config, new TranslationService(config))

      await manager.start()
      const style = document.querySelector<HTMLStyleElement>("#read-frog-userscript-site-rule-styles")
      expect(style?.textContent).toContain(testRule.injectedCss)

      manager.stop()
      expect(document.querySelector("#read-frog-userscript-site-rule-styles")).toBeNull()
    } finally {
      BUILT_IN_SITE_RULES.splice(BUILT_IN_SITE_RULES.indexOf(testRule), 1)
    }
  })

  it("observes and translates content revealed from hidden-until-found", async () => {
    const collapsed = document.createElement("div")
    collapsed.setAttribute("hidden", "until-found")
    const paragraph = document.createElement("p")
    paragraph.textContent = "Previously collapsed Wikipedia content should translate after expansion."
    collapsed.append(paragraph)
    document.body.append(collapsed)
    const config = configuredConfig()
    config.translate.page.enableTargetLanguageSkip = false
    config.translate.page.translateDocumentTitle = false
    const service = new TranslationService(config)
    const translate = vi.spyOn(service, "translate").mockImplementation((text) => Promise.resolve(`译文：${text}`))
    const manager = new PageTranslationManager(config, service)

    await manager.start()
    expect(paragraph.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(false)

    collapsed.removeAttribute("hidden")
    await settleMutations()

    expect(paragraph.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(true)
    expect(observers[0]?.observed.has(paragraph)).toBe(true)
    expect(observers[1]?.observed.has(paragraph)).toBe(true)
    emitIntersections(observers[1], [paragraph], true)
    emitIntersections(observers[0], [paragraph], true)
    await vi.waitFor(() => expect(translate).toHaveBeenCalledOnce())
    manager.stop()
  })

  it("labels and observes paragraphs inside an open shadow root", async () => {
    const host = document.createElement("div")
    const shadow = host.attachShadow({ mode: "open" })
    const paragraph = document.createElement("p")
    paragraph.textContent = "Shadow paragraph"
    shadow.append(paragraph)
    document.body.append(host)
    const config = configuredConfig()
    const manager = new PageTranslationManager(config, new TranslationService(config))

    await manager.start()

    expect(paragraph.hasAttribute(PARAGRAPH_ATTRIBUTE)).toBe(true)
    expect(observers[0]?.observed.has(paragraph)).toBe(true)
    manager.stop()
  })
})
