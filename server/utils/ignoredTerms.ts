import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { topics } from '../../shared/types/realtime'
import { normaliseSpace } from '../../shared/utils/pdfTextLayout'

/** Same cap as an issue excerpt (a term is an ignored excerpt). */
export const IGNORED_TERM_MAX = 300

export async function listIgnoredTerms(courseId: string): Promise<string[]> {
  const rows = await useDb().select({ term: schema.courseIgnoredTerms.term }).from(schema.courseIgnoredTerms)
    .where(eq(schema.courseIgnoredTerms.courseId, courseId))
    .orderBy(asc(schema.courseIgnoredTerms.term))
  return rows.map(r => r.term)
}

/** Ids of the course's decks with an issue whose excerpt is `term` (case-insensitive collation). */
async function decksWithExcerpt(courseId: string, term: string) {
  const { deckIssues, decks } = schema
  const rows = await useDb().selectDistinct({ id: deckIssues.deckId }).from(deckIssues)
    .innerJoin(decks, eq(decks.id, deckIssues.deckId))
    .where(and(eq(decks.courseId, courseId), eq(deckIssues.excerpt, term)))
  return rows.map(r => r.id)
}

/** Refreshes the open counts of the decks and pushes them and the new term list to the owner. */
async function publishChanges(courseId: string, deckIds: string[]) {
  const db = useDb()
  for (const deckId of deckIds) await refreshIssueCounts(db, deckId)
  if (deckIds.length) {
    const rows = await db.select().from(schema.decks).where(inArray(schema.decks.id, deckIds))
    for (const deck of rows) publish(topics.courseDecks(courseId), { type: 'deck.updated', courseId, deck: toDeckInfo(deck) })
  }
  const terms = await listIgnoredTerms(courseId)
  publish(topics.courseDecks(courseId), { type: 'ignoredTerms.changed', courseId, terms })
  return terms
}

/** Ignores `term` in all decks of the course: open issues with this excerpt now, and in future checks. */
export async function addIgnoredTerm(courseId: string, rawTerm: string) {
  const term = normaliseSpace(rawTerm).slice(0, IGNORED_TERM_MAX)
  const db = useDb()
  const { courseIgnoredTerms, deckIssues } = schema
  await db.insert(courseIgnoredTerms).values({ id: ulid(), courseId, term })
    .onDuplicateKeyUpdate({ set: { term: sql`${courseIgnoredTerms.term}` } })
  const deckIds = await decksWithExcerpt(courseId, term)
  if (deckIds.length) {
    // Issues ignored for one deck only become course-wide too, so removing the term restores them all.
    await db.update(deckIssues).set({ ignoredAt: new Date(), ignoredScope: 'course' })
      .where(and(inArray(deckIssues.deckId, deckIds), eq(deckIssues.excerpt, term)))
  }
  return publishChanges(courseId, deckIds)
}

/** Stops ignoring `term`: issues ignored through it are open again. */
export async function removeIgnoredTerm(courseId: string, rawTerm: string) {
  const term = normaliseSpace(rawTerm)
  const db = useDb()
  const { courseIgnoredTerms, deckIssues } = schema
  await db.delete(courseIgnoredTerms).where(and(eq(courseIgnoredTerms.courseId, courseId), eq(courseIgnoredTerms.term, term)))
  const deckIds = await decksWithExcerpt(courseId, term)
  if (deckIds.length) {
    await db.update(deckIssues).set({ ignoredAt: null, ignoredScope: null })
      .where(and(inArray(deckIssues.deckId, deckIds), eq(deckIssues.excerpt, term), eq(deckIssues.ignoredScope, 'course')))
  }
  return publishChanges(courseId, deckIds)
}
