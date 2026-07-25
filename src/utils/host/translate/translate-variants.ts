import type { TranslationActionContext } from "@/types/analytics"
import type { TranslationTextFormat } from "@/config/types"
import { translateWithActiveRuntime } from "@/runtime/translation-context"

export async function translateTextForPage(
  text: string,
  textFormat: TranslationTextFormat = "plain",
  actionContext?: TranslationActionContext,
): Promise<string> {
  void actionContext
  return await translateWithActiveRuntime(text, textFormat)
}
