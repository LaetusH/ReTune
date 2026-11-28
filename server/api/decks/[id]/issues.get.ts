import { asc, eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { DeckIssue } from '#shared/types/domain'

/** Owner: the proofreading issues of a deck (ignored ones included), in slide order. */
export default defineEventHandler(async (event): Promise<DeckIssue[]> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { deck } = await requireDeckAccess(event, id, 'owner')
  const { deckIssues } = schema
  const rows = await useDb().select().from(deckIssues)
    .where(eq(deckIssues.deckId, deck.id))
    .orderBy(asc(deckIssues.slideIndex), asc(deckIssues.id))
  return rows.map(toDeckIssue)
})
