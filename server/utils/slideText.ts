import type { DeckRow } from '../database/schema'

/** Decks whose extracted text is kept in memory (oldest evicted first). Single instance only. */
const CACHE_MAX_DECKS = 30
const cache = new Map<string, Promise<string[] | null>>()

/**
 * Text per slide of a deck (pdf.js extraction, cached per deck id; deck files never change).
 * Null if the file is missing or unreadable.
 */
export function deckSlideTexts(deck: Pick<DeckRow, 'id' | 'fileKey'>): Promise<string[] | null> {
  const cached = cache.get(deck.id)
  if (cached) {
    // Refresh the entry's position (least recently used goes first).
    cache.delete(deck.id)
    cache.set(deck.id, cached)
    return cached
  }
  const loading = (async () => {
    const data = await readBlob(useBlobStorage(), deck.fileKey)
    return data ? extractPdfText(data) : null
  })()
  cache.set(deck.id, loading)
  loading.then((pages) => {
    if (!pages) cache.delete(deck.id)
  }, () => cache.delete(deck.id))
  while (cache.size > CACHE_MAX_DECKS) cache.delete(cache.keys().next().value!)
  return loading
}
