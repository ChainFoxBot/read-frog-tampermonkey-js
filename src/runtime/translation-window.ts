export const TRANSLATION_WINDOW_MULTIPLIER = 2

export type TranslationCandidateState = "pending" | "running" | "settled"

export interface TranslationWindowCandidate<T> {
  value: T
  characters: number
  visibleCharacters: number
  visible: boolean
  eligible: boolean
  mainContent: boolean
  distance: number
  order: number
  state: TranslationCandidateState
}

export interface TranslationWindowSelection<T> {
  candidates: Array<TranslationWindowCandidate<T>>
  visibleCharacters: number
  budgetCharacters: number
}

export function translationCharacterCount(text: string): number {
  return text.replace(/\s+/g, " ").trim().length
}

export function distanceFromViewport(rect: DOMRectReadOnly, viewportHeight: number): number {
  if (rect.bottom < 0) return -rect.bottom
  if (rect.top > viewportHeight) return rect.top - viewportHeight
  return 0
}

export function visibleTranslationCharacterCount(
  characters: number,
  intersectionRatio: number,
  isIntersecting: boolean,
): number {
  if (!isIntersecting || characters <= 0) return 0
  const ratio = Math.min(1, Math.max(0, intersectionRatio))
  return Math.max(1, Math.ceil(characters * ratio))
}

export function selectTranslationWindow<T>(
  candidates: Array<TranslationWindowCandidate<T>>,
): TranslationWindowSelection<T> {
  const visibleCharacters = candidates.reduce(
    (total, candidate) => total + candidate.visibleCharacters,
    0,
  )
  const budgetCharacters = visibleCharacters * TRANSLATION_WINDOW_MULTIPLIER
  const committedCharacters = candidates.reduce((total, candidate) => {
    if (candidate.state === "running") return total + candidate.characters
    if (candidate.state === "settled" && (candidate.visible || candidate.eligible)) {
      return total + candidate.characters
    }
    return total
  }, 0)
  let remainingCharacters = Math.max(0, budgetCharacters - committedCharacters)
  const pending = candidates
    .filter((candidate) => (
      candidate.state === "pending" &&
      candidate.characters > 0 &&
      (candidate.visible || candidate.eligible)
    ))
    .sort(compareCandidates)
  const selected: Array<TranslationWindowCandidate<T>> = []

  for (const candidate of pending) {
    if (candidate.visible) {
      selected.push(candidate)
      remainingCharacters = Math.max(0, remainingCharacters - candidate.characters)
      continue
    }
    if (candidate.characters > remainingCharacters) continue
    selected.push(candidate)
    remainingCharacters -= candidate.characters
  }

  return { candidates: selected, visibleCharacters, budgetCharacters }
}

function compareCandidates<T>(
  left: TranslationWindowCandidate<T>,
  right: TranslationWindowCandidate<T>,
): number {
  if (left.visible !== right.visible) return left.visible ? -1 : 1
  if (left.mainContent !== right.mainContent) return left.mainContent ? -1 : 1
  if (left.characters !== right.characters) return right.characters - left.characters
  if (left.distance !== right.distance) return left.distance - right.distance
  return left.order - right.order
}
