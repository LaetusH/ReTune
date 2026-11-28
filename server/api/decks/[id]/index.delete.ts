import { and, eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'

export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { deck } = await requireDeckAccess(event, id, 'owner')
  const db = useDb()

  const [live] = await db.select({ id: schema.lectures.id }).from(schema.lectures)
    .where(and(eq(schema.lectures.deckId, deck.id), eq(schema.lectures.status, 'live'))).limit(1)
  if (live) throw apiError(409, 'deck_in_use', 'A live lecture uses this deck')

  // Ended lectures keep their history; the FK sets their deck reference to NULL.
  await db.delete(schema.decks).where(eq(schema.decks.id, deck.id))
  await useBlobStorage().delete(deck.fileKey)
  setResponseStatus(event, 204)
  return null
})
