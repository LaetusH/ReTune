import { and, eq, isNull, sql } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { DeckInfo } from '#shared/types/domain'

/**
 * Owner, multipart `file`: replaces the PDF with a corrected version and checks it again in the
 * background. Only for decks no lecture has shown yet (409 `deck_used`): feedback and questions refer
 * to the slides they were sent on. The topic is kept; `POST /api/decks/:id/topic` re-analyses it.
 */
export default defineEventHandler(async (event): Promise<DeckInfo> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { deck } = await requireDeckAccess(event, id, 'owner')
  const usedError = () => apiError(409, 'deck_used', 'The deck was shown in a lecture')
  if (deck.usedAt) throw usedError()
  const file = await readPdfUpload(event)

  // Conditional on "unused", so a lecture started meanwhile wins; the file is written afterwards.
  const db = useDb()
  const [result] = await db.update(schema.decks)
    .set({ pageCount: file.pageCount, sizeBytes: file.data.length, revision: sql`${schema.decks.revision} + 1` })
    .where(and(eq(schema.decks.id, deck.id), isNull(schema.decks.usedAt)))
  if (!result.affectedRows) throw usedError()
  await useBlobStorage().put(deck.fileKey, file.data)
  await proofreadInBackground(event, deck.id)

  const [updated] = await db.select().from(schema.decks).where(eq(schema.decks.id, deck.id))
  return toDeckInfo(updated!)
})
