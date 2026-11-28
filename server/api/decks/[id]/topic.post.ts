import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { DeckInfo } from '#shared/types/domain'

/** Owner: runs the topic analysis again (after a failure, once an API key is configured, or for a corrected version). */
export default defineEventHandler(async (event): Promise<DeckInfo> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { deck, course } = await requireDeckAccess(event, id, 'owner')
  const pdf = await readBlob(useBlobStorage(), deck.fileKey)
  if (!pdf) throw apiError(404, 'not_found', 'Deck file not found')

  const topic = await analyseDeckTopic(pdf, { courseTitle: course.title, deckTitle: deck.title })
  const db = useDb()
  await db.update(schema.decks).set({ ...topic, topicRevision: deck.revision }).where(eq(schema.decks.id, deck.id))
  const [updated] = await db.select().from(schema.decks).where(eq(schema.decks.id, deck.id))
  return toDeckInfo(updated!)
})
