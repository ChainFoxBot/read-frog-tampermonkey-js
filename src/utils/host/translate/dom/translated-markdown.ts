import { marked } from "marked"
import { sanitizeTranslatedHTML } from "@/utils/host/translate/dom/sanitize-translated-html"

const BLOCK_MARKDOWN_PATTERN = /(^|\n)\s{0,3}(?:#{1,6}\s|>\s|[-+*]\s|\d+[.)]\s|```|~~~)/
const INLINE_MARKDOWN_PATTERN = /(?:\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\([^\n)]+\)|(^|[^*])\*[^*\n]+\*|(^|[^_])_[^_\n]+_)/m

const MARKED_OPTIONS = {
  async: false,
  breaks: true,
  gfm: true,
} as const

export function containsCommonMarkdown(text: string): boolean {
  return BLOCK_MARKDOWN_PATTERN.test(text) || INLINE_MARKDOWN_PATTERN.test(text)
}

function parseMarkdown(text: string, block: boolean): string {
  return block
    ? marked.parse(text, MARKED_OPTIONS)
    : marked.parseInline(text, MARKED_OPTIONS)
}

export function renderTranslatedMarkdown(ownerDoc: Document, text: string): DocumentFragment {
  const block = BLOCK_MARKDOWN_PATTERN.test(text) || /\n\s*\n/.test(text)
  return sanitizeTranslatedHTML(ownerDoc, parseMarkdown(text, block))
}

export function sanitizeTranslatedHTMLWithMarkdown(
  ownerDoc: Document,
  html: string,
): DocumentFragment {
  if (!/<[a-z][\s\S]*>/i.test(html)) return renderTranslatedMarkdown(ownerDoc, html)

  const fragment = sanitizeTranslatedHTML(ownerDoc, html)
  const nodeFilter = ownerDoc.defaultView?.NodeFilter ?? NodeFilter
  const walker = ownerDoc.createTreeWalker(fragment, nodeFilter.SHOW_TEXT)
  const markdownTextNodes: Text[] = []
  let current = walker.nextNode()
  while (current) {
    const parentTag = current.parentElement?.tagName
    if (
      current.nodeType === Node.TEXT_NODE &&
      parentTag !== "CODE" &&
      parentTag !== "PRE" &&
      containsCommonMarkdown(current.nodeValue ?? "")
    ) {
      markdownTextNodes.push(current as Text)
    }
    current = walker.nextNode()
  }
  for (const textNode of markdownTextNodes) {
    textNode.replaceWith(renderTranslatedMarkdown(ownerDoc, textNode.data))
  }
  return fragment
}
