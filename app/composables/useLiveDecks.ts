import type { DeckInfo } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

/**
 * Owner: applies `deck.updated` pushes (e.g. finished proofreading) from `course:{id}:decks` to the
 * deck list in place. `refresh` re-fetches over REST after a reconnect (pushes are not replayed), and
 * when a push is for a deck the list does not have yet: right after an upload a fast check can finish
 * before the reloaded list arrives, and that list would still show the deck as pending.
 */
export function useLiveDecks(courseId: MaybeRefOrGetter<string | null | undefined>, decks: () => DeckInfo[] | null | undefined, refresh?: () => unknown) {
  const realtime = useRealtime()
  if (!import.meta.client) return

  watch(() => toValue(courseId), (id, _previous, onCleanup) => {
    if (!id) return
    onCleanup(realtime.subscribe(topics.courseDecks(id), (message) => {
      if (message.type === 'deck.updated' && !replaceDeck(decks(), message.deck)) refresh?.()
    }))
  }, { immediate: true })
  if (refresh) realtime.onReconnect(() => refresh())
}

/** Replaces the deck with the same id in place. False if it is not listed. */
export function replaceDeck(list: DeckInfo[] | null | undefined, deck: DeckInfo) {
  const index = list?.findIndex(d => d.id === deck.id) ?? -1
  if (!list || index < 0) return false
  list.splice(index, 1, deck)
  return true
}
