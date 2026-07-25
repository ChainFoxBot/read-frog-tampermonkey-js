export interface SiteRule {
  id: string
  description?: string
  matches: string | string[]
  excludeMatches?: string[]
  excludeSelectors?: string[]
  "excludeSelectors.add"?: string[]
  "excludeSelectors.remove"?: string[]
  includeSelectors?: string[]
  "includeSelectors.add"?: string[]
  "includeSelectors.remove"?: string[]
  forceBlockNodeSelectors?: string[]
  "forceBlockNodeSelectors.add"?: string[]
  "forceBlockNodeSelectors.remove"?: string[]
  forceBlockStyleSelectors?: string[]
  "forceBlockStyleSelectors.add"?: string[]
  "forceBlockStyleSelectors.remove"?: string[]
  forceInlineNodeSelectors?: string[]
  "forceInlineNodeSelectors.add"?: string[]
  "forceInlineNodeSelectors.remove"?: string[]
  forceInlineStyleSelectors?: string[]
  "forceInlineStyleSelectors.add"?: string[]
  "forceInlineStyleSelectors.remove"?: string[]
  preserveTextSelectors?: string[]
  "preserveTextSelectors.add"?: string[]
  "preserveTextSelectors.remove"?: string[]
  minCharacters?: number
  minWords?: number
  injectedCss?: string
  "injectedCss.add"?: string[]
  enabled?: boolean
}
