import type { Config } from "@/config/types"
import { providerRuntimeIdentity, providerRuntimeIdentityForId } from "@/providers/types"

export function translationContractIdentity(config: Config): string {
  return JSON.stringify({
    provider: providerRuntimeIdentity(config),
    source: config.language.sourceCode,
    target: config.language.targetCode,
    mode: config.translate.mode,
    contentAware: config.translate.enableAIContentAware,
    prompts: config.translate.customPromptsConfig,
    range: config.translate.page.range,
    targetSkip: config.translate.page.enableTargetLanguageSkip,
    skipLanguages: config.translate.page.skipLanguages,
    languageDetection: {
      ...config.languageDetection,
      provider: config.languageDetection.providerId
        ? providerRuntimeIdentityForId(config, config.languageDetection.providerId)
        : "unconfigured",
    },
    translationNodeStyle: config.translate.translationNodeStyle,
    translateDocumentTitle: config.translate.page.translateDocumentTitle,
    minCharacters: config.translate.page.minCharactersPerNode,
    minWords: config.translate.page.minWordsPerNode,
    preload: config.translate.page.preload,
    requestQueue: config.translate.requestQueueConfig,
    batchQueue: config.translate.batchQueueConfig,
  })
}
