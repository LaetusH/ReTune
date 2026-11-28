import type { H3Event } from 'h3'
import { and, eq } from 'drizzle-orm'

/** Loads a deck and checks access to its course (`owner` or `member`). */
export async function requireDeckAccess(event: H3Event, deckId: string, mode: 'owner' | 'member') {
  const [deck] = await useDb().select().from(schema.decks).where(eq(schema.decks.id, deckId)).limit(1)
  if (!deck) throw apiError(404, 'not_found', 'Deck not found')
  const access = mode === 'owner'
    ? await requireCourseOwner(event, deck.courseId)
    : await requireCourseMember(event, deck.courseId)
  return { ...access, deck }
}

/** 409 `deck_in_use` while a live lecture shows the deck (it must not be deleted or replaced then). */
export async function requireDeckNotLive(deckId: string) {
  const [live] = await useDb().select({ id: schema.lectures.id }).from(schema.lectures)
    .where(and(eq(schema.lectures.deckId, deckId), eq(schema.lectures.status, 'live'))).limit(1)
  if (live) throw apiError(409, 'deck_in_use', 'A live lecture uses this deck')
}
