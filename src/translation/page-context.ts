import Defuddle, { createMarkdownContent } from "defuddle/full"
import type { WebPagePromptContext } from "@/config/types"

export const WEB_PAGE_CONTENT_CHAR_LIMIT = 2000

interface CachedContext extends WebPagePromptContext {
  url: string
}

let cachedContext: CachedContext | null = null

function getDocumentDescription(doc: Document): string {
  for (const selector of [
    'meta[name="description"]',
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
  ]) {
    const value = doc.querySelector<HTMLMetaElement>(selector)?.content?.replace(/\s+/g, " ").trim()
    if (value) return value
  }
  return ""
}

function fallbackPageText(doc: Document): string {
  const root = doc.querySelector("main, article, [role=main]") ?? doc.body
  return (root?.textContent ?? "").replace(/\s+/g, " ").trim()
}

function createSnapshotDocument(doc: Document): Document {
  const snapshot = doc.implementation.createHTMLDocument(doc.title)
  snapshot.documentElement.innerHTML = doc.documentElement.outerHTML
  return snapshot
}

function extractPageText(doc: Document, url: string): string {
  try {
    const result = new Defuddle(createSnapshotDocument(doc), {
      separateMarkdown: true,
      url,
      useAsync: false,
    }).parse()
    if (result.contentMarkdown) return result.contentMarkdown
    if (result.content) return createMarkdownContent(result.content, url)
  } catch {
    // Host pages can contain markup Defuddle cannot parse; plain text remains usable context.
  }
  return fallbackPageText(doc)
}

export function getOrCreateWebPageContext(
  doc: Document = document,
): WebPagePromptContext {
  const url = doc.defaultView?.location.href ?? window.location.href
  if (cachedContext?.url === url) return cachedContext
  const webContent = extractPageText(doc, url).replace(/\s+/g, " ").trim()
  cachedContext = {
    url,
    webTitle: doc.title || "",
    webDescription: getDocumentDescription(doc),
    webContent: webContent.slice(0, WEB_PAGE_CONTENT_CHAR_LIMIT),
  }
  return cachedContext
}

export function clearWebPageContextCache(): void {
  cachedContext = null
}
