import type { Config } from "@/config/types"
import type { Point } from "@/types/dom"
import { findNearestAncestorBlockNodeAt } from "@/utils/host/dom/find"
import { isHTMLElement } from "@/utils/host/dom/filter"
import { walkAndLabelElement } from "@/utils/host/dom/traversal"
import { translateWalkedElement } from "@/utils/host/translate/core/translation-walker"

export {
  translateNodes,
  translateNodesBilingualMode,
  translateNodeTranslationOnlyMode,
} from "@/utils/host/translate/core/translation-modes"
export { translateWalkedElement } from "@/utils/host/translate/core/translation-walker"
export { removeAllTranslatedWrapperNodes } from "@/utils/host/translate/dom/translation-cleanup"

export async function removeOrShowNodeTranslation(
  point: Point,
  config: Config,
): Promise<boolean> {
  const node = findNearestAncestorBlockNodeAt(point)
  if (!node || !isHTMLElement(node)) return false
  const id = crypto.randomUUID()
  walkAndLabelElement(node, id, config)
  await translateWalkedElement(node, id, config, true)
  return true
}
