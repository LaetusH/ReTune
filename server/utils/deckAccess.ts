import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'

/** Loads a deck and checks access to its course (`owner` or `member`). */
export async function requireDeckAccess(event: H3Event, deckId: string, mode: 'owner' | 'member') {
  const [deck] = await useDb().select().from(schema.decks).where(eq(schema.decks.id, deckId)).limit(1)
  if (!deck) throw apiError(404, 'not_found', 'Deck not found')
  const access = mode === 'owner'
    ? await requireCourseOwner(event, deck.courseId)
    : await requireCourseMember(event, deck.courseId)
  return { ...access, deck }
}
