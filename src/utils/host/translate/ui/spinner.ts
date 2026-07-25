import type { TranslationActionContext } from "@/types/analytics"
import type { TranslationTextFormat } from "@/config/types"
import { SPINNER_CLASS, TRANSLATION_ERROR_CONTAINER_CLASS } from "@/utils/constants/dom-labels"
import { getContainingShadowRoot, getOwnerDocument } from "@/utils/host/dom/node"
import { isTranslationCancelledError } from "@/translation/cancellation"
import { ensurePresetStyles } from "@/utils/host/translate/ui/style-injector"
import { translateTextForPage } from "@/utils/host/translate/translate-variants"

const animations = new WeakMap<HTMLElement, Animation>()
let animationCount = 0
const MAX_ANIMATIONS = 60

export function cancelSpinnerAnimation(spinner: HTMLElement): void {
  const animation = animations.get(spinner)
  if (animation) {
    animations.delete(spinner)
    animationCount = Math.max(0, animationCount - 1)
    animation.cancel()
  }
}

export function createLightweightSpinner(ownerDoc: Document): HTMLElement {
  const spinner = ownerDoc.createElement("span")
  spinner.className = SPINNER_CLASS
  const reduceMotion = ownerDoc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  if (!reduceMotion && spinner.animate && animationCount < MAX_ANIMATIONS) {
    const animation = spinner.animate([{ rotate: "0deg" }, { rotate: "360deg" }], {
      duration: 600,
      iterations: Infinity,
      easing: "linear",
    })
    animations.set(spinner, animation)
    animationCount += 1
  }
  return spinner
}

export function createSpinnerInside(wrapper: HTMLElement): HTMLElement {
  ensurePresetStyles(getContainingShadowRoot(wrapper) ?? getOwnerDocument(wrapper))
  const spinner = createLightweightSpinner(getOwnerDocument(wrapper))
  wrapper.appendChild(spinner)
  return spinner
}

export async function getTranslatedTextAndRemoveSpinner(
  _nodes: ChildNode[],
  textContent: string,
  spinner: HTMLElement,
  wrapper: HTMLElement,
  isCurrent: () => boolean = () => true,
  textFormat: TranslationTextFormat = "plain",
  translateRequest: () => Promise<string> = () => translateTextForPage(textContent, textFormat),
  actionContext?: TranslationActionContext,
): Promise<string | undefined> {
  void actionContext
  try {
    if (!isCurrent()) return undefined
    const translated = await translateRequest()
    return isCurrent() ? translated : undefined
  } catch (error) {
    if (!isTranslationCancelledError(error) && isCurrent()) {
      const errorButton = wrapper.ownerDocument.createElement("button")
      errorButton.type = "button"
      errorButton.className = TRANSLATION_ERROR_CONTAINER_CLASS
      errorButton.textContent = "翻译失败，重试"
      errorButton.title = error instanceof Error ? error.message : String(error)
      errorButton.addEventListener("click", () => {
        errorButton.remove()
        void getTranslatedTextAndRemoveSpinner(
          _nodes,
          textContent,
          createSpinnerInside(wrapper),
          wrapper,
          isCurrent,
          textFormat,
          translateRequest,
        )
      })
      wrapper.appendChild(errorButton)
    }
    return undefined
  } finally {
    cancelSpinnerAnimation(spinner)
    spinner.remove()
  }
}
