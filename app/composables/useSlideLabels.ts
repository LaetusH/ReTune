import type { InjectionKey, MaybeRefOrGetter } from 'vue'
import type { DeckInfo } from '#shared/types/domain'
import type { SlideReference } from '#shared/utils/questionGroups'

interface SlideDecks {
  current: () => string | null
  title: (deckId: string) => string | null
}

const SLIDE_DECKS: InjectionKey<SlideDecks> = Symbol('slideDecks')

/**
 * Lecturer views: tells the feedback components below which deck is shown and the deck titles, so
 * a slide of another deck (the lecture switched decks) is labelled with its deck.
 */
export function provideSlideDecks(current: MaybeRefOrGetter<string | null>, decks: MaybeRefOrGetter<Pick<DeckInfo, 'id' | 'title'>[]>) {
  provide(SLIDE_DECKS, {
    current: () => toValue(current),
    title: deckId => toValue(decks).find(d => d.id === deckId)?.title ?? null,
  })
}

/**
 * Labels for the slides feedback refers to: "slide 3", or "Week 1, slide 3" when the slide belongs to
 * a deck other than the one shown now. Without `provideSlideDecks` only numbers are shown.
 */
export function useSlideLabels() {
  const { t } = useI18n()
  const decks = inject(SLIDE_DECKS, null)

  /** Title of `deckId` if it is not the deck shown now (and known), else null. */
  function otherDeck(deckId: string | null) {
    if (!decks || !deckId || deckId === decks.current()) return null
    return decks.title(deckId)
  }

  function slideLabel(slide: SlideReference) {
    const deck = otherDeck(slide.deckId)
    return deck
      ? t('feedback.questions.onDeckSlide', { deck, n: slide.index + 1 })
      : t('feedback.questions.onSlide', { n: slide.index + 1 })
  }

  /** Several slides: numbers grouped per deck, e.g. "slides 2, 5 · Week 1: slide 3". */
  function slidesLabel(slides: readonly SlideReference[]) {
    if (!slides.length) return null
    if (slides.length === 1) return slideLabel(slides[0]!)
    const perDeck = new Map<string | null, number[]>()
    for (const slide of slides) {
      const deck = otherDeck(slide.deckId)
      perDeck.set(deck, [...perDeck.get(deck) ?? [], slide.index + 1])
    }
    // The deck shown now first.
    return [...perDeck].sort(([a], [b]) => Number(a !== null) - Number(b !== null)).map(([deck, numbers]) => {
      const list = numbers.join(', ')
      if (deck === null) {
        return numbers.length === 1 ? t('feedback.questions.onSlide', { n: list }) : t('feedback.questions.onSlides', { list })
      }
      return numbers.length === 1 ? t('feedback.questions.onDeckSlide', { deck, n: list }) : t('feedback.questions.onDeckSlides', { deck, list })
    }).join(' · ')
  }

  return { slideLabel, slidesLabel }
}
