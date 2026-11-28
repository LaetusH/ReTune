import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'

export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { deck } = await requireDeckAccess(event, id, 'owner')
  await requireDeckNotLive(deck.id)

  // Ended lectures keep their history; the FK sets their deck reference to NULL.
  await useDb().delete(schema.decks).where(eq(schema.decks.id, deck.id))
  await useBlobStorage().delete(deck.fileKey)
  setResponseStatus(event, 204)
  return null
})
