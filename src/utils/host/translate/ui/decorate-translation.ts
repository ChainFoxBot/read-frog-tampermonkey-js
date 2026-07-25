import type { TranslationNodeStyleConfig } from "@/config/types"
import {
  ensureCustomCSS,
  ensurePresetStyles,
  removeCustomCSS,
} from "@/utils/host/translate/ui/style-injector"
import { getContainingShadowRoot } from "@/utils/host/dom/node"

export async function decorateTranslationNode(
  node: HTMLElement,
  style: TranslationNodeStyleConfig,
): Promise<void> {
  const root = getContainingShadowRoot(node) ?? node.ownerDocument
  node.style.setProperty("--read-frog-translation-color", style.textColor)
  if (style.isCustom && style.customCSS) {
    node.dataset.readFrogCustomTranslationStyle = "custom"
    await ensureCustomCSS(root, style.customCSS)
    return
  }
  node.dataset.readFrogCustomTranslationStyle = style.preset
  removeCustomCSS(root)
  ensurePresetStyles(root)
}
