import { and, eq } from 'drizzle-orm'
import { issueParamsSchema, updateIssueSchema } from '#shared/schemas/deck'
import type { DeckIssue, DeckInfo } from '#shared/types/domain'

/**
 * Owner: `{ ignored: true, scope }` marks an issue as a false positive, in this deck (`deck`) or, as an
 * ignored term, in all decks of the course (`course`). `{ ignored: false }` restores it; for an issue
 * ignored course-wide this removes the term, so it is restored in every deck. Returns the issue and deck.
 */
export default defineEventHandler(async (event): Promise<{ issue: DeckIssue, deck: DeckInfo }> => {
  const { id, issueId } = await getValidatedRouterParams(event, validateWith(issueParamsSchema))
  const { deck } = await requireDeckAccess(event, id, 'owner')
  const { ignored, scope } = await readValidatedBody(event, validateWith(updateIssueSchema))
  const db = useDb()
  const { deckIssues, decks } = schema
  const match = and(eq(deckIssues.id, issueId), eq(deckIssues.deckId, deck.id))

  const [row] = await db.select().from(deckIssues).where(match).limit(1)
  if (!row) throw apiError(404, 'not_found', 'Issue not found')

  if (ignored && scope === 'course') {
    await addIgnoredTerm(deck.courseId, row.excerpt)
  }
  else if (ignored && !row.ignoredAt) {
    await db.update(deckIssues).set({ ignoredAt: new Date(), ignoredScope: 'deck' }).where(match)
    await refreshIssueCounts(db, deck.id)
  }
  else if (!ignored && row.ignoredScope === 'course') {
    await removeIgnoredTerm(deck.courseId, row.excerpt)
  }
  else if (!ignored && row.ignoredAt) {
    await db.update(deckIssues).set({ ignoredAt: null, ignoredScope: null }).where(match)
    await refreshIssueCounts(db, deck.id)
  }

  const [issue] = await db.select().from(deckIssues).where(match)
  const [updated] = await db.select().from(decks).where(eq(decks.id, deck.id))
  return { issue: toDeckIssue(issue!), deck: toDeckInfo(updated!) }
})
