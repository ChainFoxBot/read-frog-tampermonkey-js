import {
  parse,
  walk,
  type AttributeSelector,
  type CssNode,
  type Selector,
} from "css-tree"

export const MAX_CUSTOM_CSS_LENGTH = 8192

const CUSTOM_STYLE_ATTRIBUTE = "data-read-frog-custom-translation-style"
const CUSTOM_STYLE_VALUE = "custom"
const ALLOWED_AT_RULES = new Set(["media", "supports", "container", "layer"])

export interface CSSValidationResult {
  valid: boolean
  error?: string
}

function isCustomStyleAttribute(node: CssNode): node is AttributeSelector {
  if (node.type !== "AttributeSelector") return false
  const value = node.value
  if (node.name.name !== CUSTOM_STYLE_ATTRIBUTE) return false
  if (node.matcher === null) return true
  return (
    node.matcher === "=" &&
    ((value?.type === "String" && value.value === CUSTOM_STYLE_VALUE) ||
      (value?.type === "Identifier" && value.name === CUSTOM_STYLE_VALUE))
  )
}

function selectorTargetsTranslationNode(selector: Selector): boolean {
  let matches = false
  walk(selector, (node) => {
    if (!isCustomStyleAttribute(node)) return
    matches = true
    return walk.break
  })
  return matches
}

function validateStylesheet(ast: CssNode): CSSValidationResult {
  let error: string | undefined
  walk(ast, (node) => {
    if (node.type === "Url") {
      error = "自定义 CSS 不允许加载外部资源（url() 或 @import）"
      return walk.break
    }
    if (node.type === "Atrule") {
      const name = node.name.toLowerCase()
      if (name === "import") {
        error = "自定义 CSS 不允许加载外部资源（url() 或 @import）"
        return walk.break
      }
      if (!ALLOWED_AT_RULES.has(name)) {
        error = `自定义 CSS 不支持全局 @${name} 规则`
        return walk.break
      }
      return
    }
    if (node.type !== "Rule") return
    if (node.prelude.type !== "SelectorList") {
      error = "自定义 CSS 规则必须限定到 Read Frog 翻译节点"
      return walk.break
    }
    for (const selector of node.prelude.children as Iterable<Selector>) {
      if (selectorTargetsTranslationNode(selector)) continue
      error = "每个自定义 CSS 选择器都必须包含翻译节点定位器"
      return walk.break
    }
  })
  return error ? { valid: false, error } : { valid: true }
}

export function validateCustomCSS(css: string): CSSValidationResult {
  if (css.length > MAX_CUSTOM_CSS_LENGTH) {
    return { valid: false, error: "自定义 CSS 不能超过 8 KB" }
  }
  if (!css.trim()) return { valid: true }
  try {
    let parseError: Error | undefined
    const ast = parse(css, {
      context: "stylesheet",
      positions: true,
      parseAtrulePrelude: true,
      parseRulePrelude: true,
      parseValue: true,
      parseCustomProperty: true,
      onParseError: (error) => {
        parseError ??= error
      },
    })
    if (parseError) {
      return { valid: false, error: `CSS 语法错误：${parseError.message.split("\n")[0]}` }
    }
    return validateStylesheet(ast)
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : "CSS 语法无效"
    return { valid: false, error: `CSS 语法错误：${message}` }
  }
}
