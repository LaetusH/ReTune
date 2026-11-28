import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { DeckInfo } from '#shared/types/domain'

/**
 * Owner: checks the slides in the background (never checked, after a failure, or once an API key is
 * configured). A no-op while the current file is already checked or being checked: it would find nothing new.
 */
export default defineEventHandler(async (event): Promise<DeckInfo> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { deck } = await requireDeckAccess(event, id, 'owner')
  if (!toDeckProofread(deck).current) await proofreadInBackground(event, deck.id)
  const [updated] = await useDb().select().from(schema.decks).where(eq(schema.decks.id, deck.id))
  return toDeckInfo(updated!)
})
