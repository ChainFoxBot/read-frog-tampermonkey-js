import { validateCustomCSS } from "@/translation/custom-css"

const PRESET_STYLE_ID = "read-frog-userscript-translation-styles"
const CUSTOM_STYLE_ID = "read-frog-userscript-custom-translation-styles"
const SITE_RULE_STYLE_ID = "read-frog-userscript-site-rule-styles"

const BASE_STYLES = `
:root {
  --read-frog-brand: oklch(0.63 0.12 162.48);
  --read-frog-muted-foreground: oklch(0.52 0.016 285.938);
}
.read-frog-translated-content-wrapper,
.read-frog-translated-content-wrapper * {
  overflow-wrap: anywhere;
  word-break: normal;
  user-select: text;
  text-decoration-skip-ink: auto;
}
.read-frog-translated-content-wrapper { display: inline; }
.read-frog-translated-block-content {
  display: inline-block;
  margin: 8px 0 !important;
  color: inherit;
  font-family: inherit;
}
.read-frog-translated-block-content[data-read-frog-float-wrap="true"] { display: block !important; }
.read-frog-translated-inline-content {
  display: inline;
  color: inherit;
  font-family: inherit;
  text-decoration: inherit;
}
.read-frog-translated-content-wrapper :where(p, blockquote, ul, ol, pre) { margin: 0.45em 0 !important; }
.read-frog-translated-content-wrapper :where(ul, ol) { padding-inline-start: 1.5em !important; }
.read-frog-translated-content-wrapper :where(li) { margin: 0.18em 0 !important; }
.read-frog-translated-content-wrapper :where(blockquote) {
  padding: 0.35em 0.65em !important;
  border: 1px solid oklch(0.88 0.015 255) !important;
  border-radius: 4px;
  background: oklch(0.975 0.008 255);
}
.read-frog-translated-content-wrapper :where(code) {
  padding: 0.12em 0.32em;
  border-radius: 3px;
  background: oklch(0.94 0.01 255);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9em;
}
.read-frog-translated-content-wrapper :where(pre) { overflow-x: auto; padding: 0.65em !important; background: oklch(0.94 0.01 255); }
.read-frog-translated-content-wrapper :where(pre code) { padding: 0; background: transparent; }
.read-frog-translated-content-wrapper :where(a) { color: oklch(0.52 0.17 255); text-decoration: underline; }
.read-frog-translated-content-wrapper[lang="zh"],
.read-frog-translated-content-wrapper[lang="zh"] * {
  font-family: "PingFang SC", "Microsoft YaHei", "Source Han Sans SC", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
}
.read-frog-translated-content-wrapper[lang="zh-TW"],
.read-frog-translated-content-wrapper[lang="zh-TW"] * {
  font-family: "PingFang TC", "Microsoft JhengHei", "Source Han Sans TC", "Noto Sans TC", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
}
.read-frog-translated-content-wrapper[lang="ja"],
.read-frog-translated-content-wrapper[lang="ja"] * {
  font-family: "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, "Noto Sans JP", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
}
.read-frog-translated-content-wrapper[lang="ar"],
.read-frog-translated-content-wrapper[lang="ar"] *,
.read-frog-translated-content-wrapper[lang="fa"],
.read-frog-translated-content-wrapper[lang="fa"] *,
.read-frog-translated-content-wrapper[lang="ur"],
.read-frog-translated-content-wrapper[lang="ur"] * {
  font-family: "SF Arabic", "Noto Sans Arabic", "Noto Naskh Arabic", "Geeza Pro", "Segoe UI", Tahoma, Arial, sans-serif;
  font-feature-settings: "rlig" 1, "calt" 1;
}
[data-read-frog-custom-translation-style]:not([data-read-frog-custom-translation-style="custom"]) {
  color: var(--read-frog-translation-color, #272a36) !important;
}
[data-read-frog-custom-translation-style="blur"] {
  filter: blur(4px);
  opacity: 0.75;
  transition: filter 0.1s ease-in-out, opacity 0.1s ease-in-out;
}
[data-read-frog-custom-translation-style="blur"]:hover { filter: blur(0); opacity: 1; }
.read-frog-translated-block-content[data-read-frog-custom-translation-style="blockquote"] {
  border-left: 4px solid var(--read-frog-brand);
  padding: 4px 0 4px 8px;
}
[data-read-frog-custom-translation-style="weakened"] { opacity: 0.68; }
[data-read-frog-custom-translation-style="dashedLine"],
[data-read-frog-custom-translation-style="dashedLine"] * {
  text-decoration-line: underline !important;
  text-decoration-style: dashed !important;
  text-decoration-color: var(--read-frog-brand) !important;
  text-underline-offset: 5px;
}
[data-read-frog-custom-translation-style="border"] {
  border: 1px solid var(--read-frog-brand);
  padding: 2px 4px;
  border-radius: 4px;
}
[data-read-frog-custom-translation-style="textColor"] { color: var(--read-frog-translation-color, #272a36) !important; }
[data-read-frog-custom-translation-style="background"] {
  background-color: color-mix(in srgb, var(--read-frog-brand) 15%, transparent);
  padding: 2px 4px;
  border-radius: 4px;
}
:where(.read-frog-spinner) {
  display: inline-block !important;
  width: 16px !important;
  height: 16px !important;
  margin: 0 7px !important;
  border: 2.5px solid oklch(0.86 0.055 255) !important;
  border-top-color: oklch(0.57 0.19 255) !important;
  border-radius: 50% !important;
  box-sizing: border-box !important;
  vertical-align: middle !important;
}
:where(.read-frog-translation-error-container) {
  all: unset;
  cursor: pointer;
  margin-inline: 6px;
  color: oklch(0.52 0.2 27);
  font: 12px/1.4 -apple-system, BlinkMacSystemFont, sans-serif;
}
`

function isDocumentRoot(root: Document | ShadowRoot): root is Document {
  // Settings render in a separate about:blank realm, where `instanceof Document`
  // against the host page constructor is false.
  return root.nodeType === Node.DOCUMENT_NODE
}

function container(root: Document | ShadowRoot): ParentNode {
  return isDocumentRoot(root) ? root.head : root
}

function ownerDocument(root: Document | ShadowRoot): Document {
  return isDocumentRoot(root) ? root : root.ownerDocument
}

function upsertStyle(root: Document | ShadowRoot, id: string, css: string): void {
  let style = root.querySelector<HTMLStyleElement>(`#${id}`)
  if (!style) {
    style = ownerDocument(root).createElement("style")
    style.id = id
    container(root).appendChild(style)
  }
  if (style.textContent !== css) style.textContent = css
}

export function ensurePresetStyles(root: Document | ShadowRoot): void {
  const css = isDocumentRoot(root) ? BASE_STYLES : BASE_STYLES.replace(/:root/g, ":host")
  upsertStyle(root, PRESET_STYLE_ID, css)
}

export function ensureSiteRuleCSS(root: Document | ShadowRoot, css: string): void {
  upsertStyle(root, SITE_RULE_STYLE_ID, css)
}

export function removeSiteRuleCSS(root: Document | ShadowRoot): void {
  root.querySelector(`#${SITE_RULE_STYLE_ID}`)?.remove()
}

export function ensureCustomCSS(root: Document | ShadowRoot, css: string): Promise<void> {
  const result = validateCustomCSS(css)
  if (!result.valid) throw new Error(result.error ?? "自定义 CSS 无效")
  ensurePresetStyles(root)
  upsertStyle(root, CUSTOM_STYLE_ID, css)
  return Promise.resolve()
}

export function removeCustomCSS(root: Document | ShadowRoot): void {
  root.querySelector(`#${CUSTOM_STYLE_ID}`)?.remove()
}
