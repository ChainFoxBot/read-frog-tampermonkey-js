const ALLOWED_TAGS = new Set([
  "A",
  "ABBR",
  "B",
  "BDI",
  "BDO",
  "BLOCKQUOTE",
  "BR",
  "CITE",
  "CODE",
  "DD",
  "DEL",
  "DFN",
  "DIV",
  "DL",
  "DT",
  "EM",
  "FIGCAPTION",
  "FIGURE",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "I",
  "INS",
  "KBD",
  "LI",
  "MARK",
  "OL",
  "P",
  "PRE",
  "Q",
  "RP",
  "RT",
  "RUBY",
  "S",
  "SAMP",
  "SMALL",
  "SPAN",
  "STRONG",
  "SUB",
  "SUP",
  "TABLE",
  "TBODY",
  "TD",
  "TFOOT",
  "TH",
  "THEAD",
  "TIME",
  "TR",
  "U",
  "UL",
  "VAR",
  "WBR",
])

const DROP_WITH_CONTENT = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH"])
const ALLOWED_ATTRIBUTES = new Set([
  "alt",
  "aria-label",
  "aria-hidden",
  "class",
  "colspan",
  "datetime",
  "dir",
  "href",
  "lang",
  "rel",
  "rowspan",
  "target",
  "title",
])
const URL_ATTRIBUTES = new Set(["href", "src", "xlink:href"])

function isSafeURL(value: string): boolean {
  const normalized = Array.from(value.trim())
    .filter((character) => character.charCodeAt(0) > 0x20)
    .join("")
    .toLowerCase()
  return !normalized.startsWith("javascript:") && !normalized.startsWith("vbscript:") && !normalized.startsWith("data:")
}

export function sanitizeTranslatedHTML(ownerDoc: Document, html: string): DocumentFragment {
  const template = ownerDoc.createElement("template")
  template.innerHTML = html

  for (const element of [...template.content.querySelectorAll("*")]) {
    if (DROP_WITH_CONTENT.has(element.tagName)) {
      element.remove()
      continue
    }
    if (!ALLOWED_TAGS.has(element.tagName)) {
      element.replaceWith(...element.childNodes)
      continue
    }

    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase()
      if (name.startsWith("on") || !ALLOWED_ATTRIBUTES.has(name)) {
        element.removeAttribute(attribute.name)
        continue
      }
      if (URL_ATTRIBUTES.has(name) && !isSafeURL(attribute.value)) {
        element.removeAttribute(attribute.name)
      }
    }
    if (element.tagName === "A" && element.getAttribute("target") === "_blank") {
      element.setAttribute("rel", "noopener noreferrer")
    }
  }

  return template.content
}
