import { and, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { DeckIssue, DeckIssueKind, DeckProofread, DeckProofreadStatus } from '../../shared/types/domain'
import { DECK_ISSUE_KINDS } from '../../shared/types/domain'
import { topics } from '../../shared/types/realtime'
import { findExcerpt, normaliseSpace } from '../../shared/utils/pdfTextLayout'
import type { DeckIssueRow, DeckRow } from '../database/schema'

export const PROOFREAD_MAX_ISSUES = 60
const ISSUE_TEXT_MAX = 300
/** Long decks with many issues need room for the reply; a little wait before the lecture is fine. */
const PROOFREAD_TIMEOUT_MS = 90_000
const PROOFREAD_MAX_TOKENS = 4_000
const MIN_TEXT_CHARS = 20

export const DECK_PROOFREAD_SYSTEM_PROMPT = `You proofread the slides of a university lecture before it is given.
You get the course title, the deck title and the text extracted from each slide of the PDF.
Report mistakes the lecturer should fix, of two kinds:
- "typo": spelling mistakes, typing errors, wrong, missing or duplicated words, grammar and punctuation errors, inconsistent spelling of the same term.
- "content": statements that are clearly wrong in substance: factual errors, wrong formulas, numbers, definitions or code, contradictions between slides. Only report what you are confident about.
Do not report style preferences, missing content, abbreviations, technical terms, names, code identifiers, or valid alternative spellings (e.g. British vs. American).
The text was extracted from a PDF: ignore spacing, line breaks, hyphenation, bullet characters, broken math notation and words that the extraction merged or split.
For each mistake reply with "slide" (the number from the slide marker), "kind", "excerpt" (the wrong text copied exactly from the slide, only the few words needed to find it), "suggestion" (the corrected replacement for the excerpt, or "" if there is no simple replacement) and "explanation" (one short sentence).
Write suggestion and explanation in the language of the slides. Report each mistake once, in slide order. If there are no mistakes, reply with an empty list.`

export const deckProofreadJsonSchema = {
  type: 'object',
  properties: {
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slide: { type: 'integer' },
          kind: { type: 'string', enum: [...DECK_ISSUE_KINDS] },
          excerpt: { type: 'string' },
          suggestion: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['slide', 'kind', 'excerpt', 'suggestion', 'explanation'],
        additionalProperties: false,
      },
    },
  },
  required: ['issues'],
  additionalProperties: false,
}

const capped = z.string().transform(s => normaliseSpace(s).slice(0, ISSUE_TEXT_MAX))

export const deckProofreadReplySchema = z.object({
  issues: z.array(z.object({
    slide: z.number().int(),
    kind: z.enum(DECK_ISSUE_KINDS),
    excerpt: capped,
    suggestion: capped,
    explanation: capped,
  })),
})

export interface ProofreadIssue {
  slideIndex: number
  kind: DeckIssueKind
  excerpt: string
  suggestion: string | null
  explanation: string | null
}

/**
 * Turns the model's reply into storable issues: drops no-op and duplicate issues, moves an issue to the
 * slide that actually contains its excerpt, and drops typos whose excerpt is on no slide (invented).
 */
export function normaliseIssues(reply: z.output<typeof deckProofreadReplySchema>, pages: string[]): ProofreadIssue[] {
  const result: ProofreadIssue[] = []
  const seen = new Set<string>()
  for (const issue of reply.issues) {
    if (!issue.excerpt || issue.suggestion === issue.excerpt) continue
    let slideIndex = issue.slide - 1
    if (findExcerpt(pages[slideIndex] ?? '', issue.excerpt) < 0) {
      const found = pages.findIndex(page => findExcerpt(page, issue.excerpt) >= 0)
      if (found >= 0) slideIndex = found
      else if (issue.kind === 'typo' || slideIndex < 0 || slideIndex >= pages.length) continue
    }
    const key = `${slideIndex}\n${issue.excerpt}\n${issue.suggestion}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push({
      slideIndex,
      kind: issue.kind,
      excerpt: issue.excerpt,
      suggestion: issue.suggestion || null,
      explanation: issue.explanation || null,
    })
    if (result.length >= PROOFREAD_MAX_ISSUES) break
  }
  return result.sort((a, b) => a.slideIndex - b.slideIndex)
}

/** Same issue across re-checks (the slide may move when slides are inserted, so it is not part of it). */
export function issueKey(issue: Pick<ProofreadIssue, 'excerpt' | 'suggestion'>) {
  return `${issue.excerpt.toLowerCase()}\n${(issue.suggestion ?? '').toLowerCase()}`
}

type Outcome = { status: Exclude<DeckProofreadStatus, 'pending'>, issues: ProofreadIssue[] }

/** Extracts the text and asks the model. Never throws: failures become a status. */
export async function proofreadPdf(pdf: Uint8Array, context: { courseTitle: string, deckTitle: string }): Promise<Outcome> {
  if (!aiEnabled()) return { status: 'disabled', issues: [] }
  const pages = await extractPdfText(pdf)
  if (!pages || pages.join('').length < MIN_TEXT_CHARS) return { status: 'no_text', issues: [] }
  try {
    const reply = await completeJson({
      name: 'deck_proofread',
      system: DECK_PROOFREAD_SYSTEM_PROMPT,
      user: buildDeckTopicPrompt({ ...context, pages }),
      jsonSchema: deckProofreadJsonSchema,
      schema: deckProofreadReplySchema,
      maxTokens: PROOFREAD_MAX_TOKENS,
      timeoutMs: PROOFREAD_TIMEOUT_MS,
    })
    return { status: 'ready', issues: normaliseIssues(reply, pages) }
  }
  catch (error) {
    console.warn(`[proofread] check failed: ${(error as Error).message}`)
    return { status: 'failed', issues: [] }
  }
}

/** Statuses whose result (or running check) holds for the file it was made for. */
const SETTLED_STATUSES: readonly DeckProofreadStatus[] = ['pending', 'ready', 'no_text']

export function toDeckProofread(deck: Pick<DeckRow, 'proofreadStatus' | 'proofreadTypos' | 'proofreadContent' | 'proofreadRevision' | 'revision'>): DeckProofread {
  return {
    status: deck.proofreadStatus,
    typos: deck.proofreadTypos,
    contentNotes: deck.proofreadContent,
    current: SETTLED_STATUSES.includes(deck.proofreadStatus) && deck.proofreadRevision === deck.revision,
  }
}

export function toDeckIssue(row: DeckIssueRow): DeckIssue {
  return {
    id: row.id,
    slideIndex: row.slideIndex,
    kind: row.kind,
    excerpt: row.excerpt,
    suggestion: row.suggestion,
    explanation: row.explanation,
    ignored: row.ignoredAt !== null,
    ignoredInCourse: row.ignoredAt !== null && row.ignoredScope === 'course',
  }
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Recomputes the open issue counts on the deck row. */
export async function refreshIssueCounts(db: Database | Tx, deckId: string) {
  const { deckIssues, decks } = schema
  const [counts] = await db
    .select({
      typos: sql<number>`coalesce(sum(${deckIssues.kind} = 'typo'), 0)`,
      content: sql<number>`coalesce(sum(${deckIssues.kind} = 'content'), 0)`,
    })
    .from(deckIssues)
    .where(and(eq(deckIssues.deckId, deckId), isNull(deckIssues.ignoredAt)))
  await db.update(decks)
    .set({ proofreadTypos: Number(counts?.typos ?? 0), proofreadContent: Number(counts?.content ?? 0) })
    .where(eq(decks.id, deckId))
}

async function publishDeck(deckId: string) {
  const [deck] = await useDb().select().from(schema.decks).where(eq(schema.decks.id, deckId))
  if (deck) publish(topics.courseDecks(deck.courseId), { type: 'deck.updated', courseId: deck.courseId, deck: toDeckInfo(deck) })
  return deck
}

/**
 * Marks the deck as being checked and returns the run token for `runProofread`, or null without AI
 * (then the status is `disabled` and nothing runs). A new run supersedes a running one.
 */
export async function startProofread(deckId: string): Promise<string | null> {
  const run = aiEnabled() ? ulid() : null
  const db = useDb()
  // Without AI nothing replaces the issues of a previous file: drop them.
  if (!run) await db.delete(schema.deckIssues).where(eq(schema.deckIssues.deckId, deckId))
  await db.update(schema.decks)
    .set({
      proofreadStatus: run ? 'pending' : 'disabled',
      proofreadRun: run,
      // The run checks the file as it is now.
      proofreadRevision: run ? sql`${schema.decks.revision}` : null,
      ...(run ? {} : { proofreadTypos: 0, proofreadContent: 0 }),
    })
    .where(eq(schema.decks.id, deckId))
  return run
}

/**
 * Checks the stored file and replaces the deck's issues, then publishes `deck.updated` to the owner.
 * Issues the lecturer ignored before stay ignored, and so do excerpts that are ignored terms of the
 * course. A superseded run (re-check, new file) stores nothing.
 */
export async function runProofread(deckId: string, run: string) {
  const db = useDb()
  const [row] = await db
    .select({ deck: schema.decks, courseTitle: schema.courses.title })
    .from(schema.decks)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.decks.courseId))
    .where(eq(schema.decks.id, deckId))
  if (!row || row.deck.proofreadRun !== run) return
  const pdf = await readBlob(useBlobStorage(), row.deck.fileKey)
  const outcome: Outcome = pdf
    ? await proofreadPdf(pdf, { courseTitle: row.courseTitle, deckTitle: row.deck.title })
    : { status: 'failed', issues: [] }

  const stored = await retryTransaction(async (tx) => {
    const { decks, deckIssues } = schema
    const [current] = await tx.select({ run: decks.proofreadRun }).from(decks).where(eq(decks.id, deckId)).for('update')
    if (current?.run !== run) return false
    const ignored = new Set(
      (await tx.select().from(deckIssues).where(eq(deckIssues.deckId, deckId)))
        .filter(issue => issue.ignoredAt && issue.ignoredScope !== 'course')
        .map(issueKey),
    )
    const terms = new Set((await tx.select({ term: schema.courseIgnoredTerms.term }).from(schema.courseIgnoredTerms)
      .where(eq(schema.courseIgnoredTerms.courseId, row.deck.courseId))).map(t => t.term.toLowerCase()))
    await tx.delete(deckIssues).where(eq(deckIssues.deckId, deckId))
    if (outcome.issues.length) {
      const now = new Date()
      await tx.insert(deckIssues).values(outcome.issues.map((issue) => {
        const scope = terms.has(issue.excerpt.toLowerCase()) ? 'course' as const : ignored.has(issueKey(issue)) ? 'deck' as const : null
        return { id: ulid(), deckId, ...issue, ignoredAt: scope ? now : null, ignoredScope: scope }
      }))
    }
    await tx.update(decks).set({ proofreadStatus: outcome.status, proofreadRun: null }).where(eq(decks.id, deckId))
    await refreshIssueCounts(tx, deckId)
    return true
  })
  if (stored) await publishDeck(deckId)
}

/** Starts a check in the background of the request (the response does not wait for it). */
export async function proofreadInBackground(event: { waitUntil: (promise: Promise<unknown>) => void }, deckId: string) {
  const run = await startProofread(deckId)
  if (!run) return
  event.waitUntil(runProofread(deckId, run).catch(async (error) => {
    console.error(`[proofread] ${(error as Error).message}`)
    // Never leave the deck pending: make the failure retryable.
    await useDb().update(schema.decks).set({ proofreadStatus: 'failed', proofreadRun: null })
      .where(and(eq(schema.decks.id, deckId), eq(schema.decks.proofreadRun, run)))
      .then(() => publishDeck(deckId), () => {})
  }))
}

/** After a restart no check is running any more: pending ones become retryable failures. */
export async function resetStaleProofreads() {
  await useDb().update(schema.decks)
    .set({ proofreadStatus: 'failed', proofreadRun: null })
    .where(eq(schema.decks.proofreadStatus, 'pending'))
}
