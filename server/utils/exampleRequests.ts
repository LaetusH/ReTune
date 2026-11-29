import { and, desc, eq, isNull, lt, ne, or } from 'drizzle-orm'
import type { ExampleState, FeedbackExample } from '../../shared/types/domain'
import { topics } from '../../shared/types/realtime'
import type { FeedbackEventRow } from '../database/schema'
import type { ExampleContext, ExampleOutcome } from './examples'
import { EXAMPLE_PIPELINE_BUDGET_MS } from './examples'
import type { WikipediaLanguage } from './wikipedia'

/** AI example lookups per student and lecture; above it the signal still counts, without an example. */
export const exampleStudentLimiter = createRateLimiter({ limit: 3, windowMs: 10 * 60_000 })
/** Pipeline runs per lecture (cached answers are free); above it requests go to the lecturer. */
export const exampleLectureLimiter = createRateLimiter({ limit: 30, windowMs: 10 * 60_000 })

/** A request still pending this long was lost (e.g. server restart) and is escalated. */
export const EXAMPLE_STALE_MS = EXAMPLE_PIPELINE_BUDGET_MS + 30_000
const COURSE_DECKS_MAX = 20
/** Stored examples of a slide looked at when reusing one. */
const STORED_EXAMPLES_MAX = 50

/**
 * Students on the same slide share one running lookup; ready answers are also kept for 10 min (they
 * are reused from the database anyway), "no example" outcomes for 2 min.
 */
const READY_TTL_MS = 10 * 60_000
const ESCALATED_TTL_MS = 2 * 60_000
const OUTCOME_CACHE_MAX = 200
const outcomes = new Map<string, { expires: number, outcome: Promise<ExampleOutcome> }>()

/**
 * Example columns of a new need_example row. An example already found for this slide of the deck
 * that the student has not been given yet is stored right away (no lookup, no budget used);
 * otherwise a lookup is started (`pending`) and the student's example budget is consumed.
 */
export async function initialExampleColumns(userId: string, lectureId: string, deckId: string | null, slideIndex: number | null) {
  const stored = deckId && slideIndex !== null ? await storedExamples(deckId, slideIndex, userId) : null
  if (stored?.reusable) return columnsFor(stored.reusable)
  // Without AI there is nothing to try: the lecturer gets the request right away, the student is told why.
  if (!aiEnabled()) return { exampleStatus: 'escalated' as const, exampleReason: 'ai_unavailable' as const }
  return { exampleStatus: exampleStudentLimiter.consume(`${userId}:${lectureId}`).ok ? 'pending' as const : null, exampleReason: null }
}

/**
 * The examples a student was given for a slide (`deckId` + `slideIndex`, any lecture; without a deck
 * only this lecture), newest first and each text once, plus their lookups still running in this
 * lecture: what "Need an example" shows again before another one is requested.
 */
export async function previousExamples(userId: string, lectureId: string, deckId: string | null, slideIndex: number): Promise<ExampleState[]> {
  const { feedbackEvents } = schema
  const rows = await useDb().select().from(feedbackEvents).where(and(
    eq(feedbackEvents.userId, userId),
    eq(feedbackEvents.type, 'need_example'),
    eq(feedbackEvents.slideIndex, slideIndex),
    deckId ? eq(feedbackEvents.deckId, deckId) : and(isNull(feedbackEvents.deckId), eq(feedbackEvents.lectureId, lectureId)),
    or(
      eq(feedbackEvents.exampleStatus, 'ready'),
      and(eq(feedbackEvents.exampleStatus, 'pending'), eq(feedbackEvents.lectureId, lectureId)),
    ),
  )).orderBy(desc(feedbackEvents.createdAt), desc(feedbackEvents.id)).limit(STORED_EXAMPLES_MAX)
  const texts = new Set<string>()
  const states: ExampleState[] = []
  for (const row of rows) {
    if (row.exampleText) {
      if (texts.has(row.exampleText)) continue
      texts.add(row.exampleText)
    }
    states.push({ eventId: row.id, example: toFeedbackExample(row) })
  }
  return states
}

export function toFeedbackExample(row: FeedbackEventRow): FeedbackExample | null {
  if (!row.exampleStatus) return null
  const source = row.exampleStatus === 'ready' && row.exampleSourceKind && row.exampleSourceTitle
    ? { kind: row.exampleSourceKind, title: row.exampleSourceTitle, slide: row.exampleSourceSlide, url: row.exampleSourceUrl }
    : null
  return {
    status: row.exampleStatus,
    text: row.exampleStatus === 'ready' ? row.exampleText : null,
    title: row.exampleStatus === 'ready' ? row.exampleTitle : null,
    concept: row.exampleStatus === 'ready' ? row.exampleConcept : null,
    source,
    reason: row.exampleStatus === 'escalated' ? row.exampleReason : null,
    lecturerRequestedAt: row.exampleStatus === 'ready' ? row.exampleLecturerRequestedAt?.toISOString() ?? null : null,
  }
}

function columnsFor(outcome: ExampleOutcome) {
  if (outcome.status === 'ready') {
    return {
      exampleStatus: 'ready' as const,
      exampleText: outcome.text,
      exampleTitle: outcome.title,
      exampleConcept: outcome.concept,
      exampleSourceKind: outcome.source.kind,
      exampleSourceTitle: outcome.source.title.slice(0, 300),
      exampleSourceSlide: outcome.source.slide,
      exampleSourceUrl: outcome.source.url?.slice(0, 1000) ?? null,
      exampleReason: null,
    }
  }
  return {
    exampleStatus: 'escalated' as const,
    exampleText: null,
    exampleTitle: null,
    exampleConcept: null,
    exampleSourceKind: null,
    exampleSourceTitle: null,
    exampleSourceSlide: null,
    exampleSourceUrl: null,
    exampleReason: outcome.reason,
  }
}

/** Writes the outcome if the row is still pending, then tells the lecturer. */
async function settle(eventId: string, lectureId: string, outcome: ExampleOutcome) {
  const columns = columnsFor(outcome)
  const { feedbackEvents } = schema
  const [update] = await useDb().update(feedbackEvents).set(columns)
    .where(and(eq(feedbackEvents.id, eventId), eq(feedbackEvents.exampleStatus, 'pending')))
  if (!update.affectedRows) return
  const [row] = await useDb().select().from(feedbackEvents).where(eq(feedbackEvents.id, eventId))
  publish(topics.lectureFeedback(lectureId), { type: 'example.updated', lectureId, eventId, example: toFeedbackExample(row!)! })
}

const ESCALATED: ExampleOutcome = { status: 'escalated', reason: null, attempts: [] }
const AI_FAILED: ExampleOutcome = { status: 'escalated', reason: 'ai_failed', attempts: [] }

function defaultDeps(courseId: string) {
  return {
    generate: (prompt: string, timeoutMs: number) => completeJson({
      name: 'example_generation',
      system: EXAMPLE_GENERATION_SYSTEM_PROMPT,
      user: prompt,
      jsonSchema: exampleGenerationJsonSchema,
      schema: exampleGenerationReplySchema,
      // Reasoning models spend hidden tokens from this budget before the JSON answer.
      maxTokens: 2_000,
      timeoutMs,
    }),
    review: (prompt: string, timeoutMs: number) => completeJson({
      name: 'example_review',
      system: EXAMPLE_REVIEW_SYSTEM_PROMPT,
      user: prompt,
      jsonSchema: exampleReviewJsonSchema,
      schema: exampleReviewReplySchema,
      maxTokens: 1_000,
      timeoutMs,
    }),
    courseDecks: async () => {
      const decks = await useDb().select().from(schema.decks).where(eq(schema.decks.courseId, courseId))
        .orderBy(desc(schema.decks.createdAt)).limit(COURSE_DECKS_MAX)
      const texts = await Promise.all(decks.map(async deck => ({ id: deck.id, title: deck.title, pages: await deckSlideTexts(deck) ?? [] })))
      return texts.filter(d => d.pages.length)
    },
    fetchLink: (url: string, timeoutMs: number) => fetchPublicPage(url, { timeoutMs }),
    searchWeb: wikipediaEnabled()
      ? (query: string, lang: WikipediaLanguage, timeoutMs: number) => searchWikipedia(query, lang, { timeoutMs })
      : null,
  }
}

/**
 * Ready examples already found for this slide of the deck (any lecture, newest first): the deck
 * cannot change once a lecture used it, so they still fit. Also returns the texts this student
 * was given for that slide, which they evidently did not help.
 */
async function storedExamples(deckId: string, slideIndex: number, userId: string, eventId?: string) {
  const { feedbackEvents } = schema
  const rows = await useDb().select().from(feedbackEvents).where(and(
    eq(feedbackEvents.deckId, deckId),
    eq(feedbackEvents.slideIndex, slideIndex),
    eq(feedbackEvents.type, 'need_example'),
    eq(feedbackEvents.exampleStatus, 'ready'),
    eventId ? ne(feedbackEvents.id, eventId) : undefined,
  )).orderBy(desc(feedbackEvents.createdAt)).limit(STORED_EXAMPLES_MAX)
  const seen = new Set(rows.filter(r => r.userId === userId).map(r => r.exampleText ?? ''))
  const fresh = rows.find(r => r.exampleText && !seen.has(r.exampleText))
  return { reusable: fresh ? toStoredOutcome(fresh) : null, seen: [...seen].filter(Boolean) }
}

function toStoredOutcome(row: FeedbackEventRow): ExampleOutcome | null {
  if (!row.exampleText || !row.exampleSourceKind || !row.exampleSourceTitle) return null
  return {
    status: 'ready',
    text: row.exampleText,
    title: row.exampleTitle,
    concept: row.exampleConcept,
    source: { kind: row.exampleSourceKind, title: row.exampleSourceTitle, slide: row.exampleSourceSlide, url: row.exampleSourceUrl },
    attempts: [],
  }
}

/**
 * Looks for an example for a pending need_example row and stores the result (`ready` or
 * `escalated`). An example already found for the same deck slide is reused without asking the
 * AI, unless this student was given it before: then a different one is generated.
 * Never throws: on any failure the request is escalated to the lecturer.
 */
export async function resolveExampleRequest(eventId: string) {
  const { feedbackEvents, lectures, courses, decks } = schema
  const [row] = await useDb()
    .select({ event: feedbackEvents, lecture: lectures, courseTitle: courses.title, deck: decks })
    .from(feedbackEvents)
    .innerJoin(lectures, eq(lectures.id, feedbackEvents.lectureId))
    .innerJoin(courses, eq(courses.id, lectures.courseId))
    // The deck the request was sent on, not the one shown now.
    .leftJoin(decks, eq(decks.id, feedbackEvents.deckId))
    .where(eq(feedbackEvents.id, eventId))
    .limit(1)
  if (!row || row.event.exampleStatus !== 'pending') return
  const lectureId = row.lecture.id
  const slideIndex = row.event.slideIndex

  let outcome: ExampleOutcome
  try {
    const stored = row.deck && slideIndex !== null
      ? await storedExamples(row.deck.id, slideIndex, row.event.userId, eventId)
      : { reusable: null, seen: [] }
    // Same slide, same lookup: keyed by deck (shared across lectures), else by lecture.
    const key = `${row.deck ? `deck:${row.deck.id}:${row.deck.revision}` : `lecture:${lectureId}`}:${slideIndex ?? '-'}`
    const cached = outcomes.get(key)
    const cachedOutcome = cached && cached.expires > Date.now() ? await cached.outcome : null
    if (stored.reusable) {
      outcome = stored.reusable
    }
    // A cached example this student already got does not help them: look for another one.
    else if (cachedOutcome && !(cachedOutcome.status === 'ready' && stored.seen.includes(cachedOutcome.text))) {
      outcome = cachedOutcome
    }
    else if (!exampleLectureLimiter.consume(lectureId).ok) {
      outcome = ESCALATED
    }
    else {
      const context: ExampleContext = {
        courseTitle: row.courseTitle,
        lectureTitle: row.lecture.title,
        deck: row.deck && {
          id: row.deck.id,
          title: row.deck.title,
          pageCount: row.deck.pageCount,
          topicSummary: row.deck.topicSummary,
          topicKeywords: toDeckTopic(row.deck).keywords,
        },
        slideIndex,
        currentPages: row.deck ? await deckSlideTexts(row.deck) : null,
        avoid: stored.seen,
      }
      const running = runExamplePipeline(context, defaultDeps(row.lecture.courseId))
      outcomes.set(key, { expires: Date.now() + EXAMPLE_PIPELINE_BUDGET_MS, outcome: running })
      outcome = await running
      // An AI failure says nothing about the slide: the next student tries again.
      if (outcome.status === 'escalated' && outcome.reason) outcomes.delete(key)
      else outcomes.set(key, { expires: Date.now() + (outcome.status === 'ready' ? READY_TTL_MS : ESCALATED_TTL_MS), outcome: running })
      while (outcomes.size > OUTCOME_CACHE_MAX) outcomes.delete(outcomes.keys().next().value!)
      console.info(`[examples] ${outcome.status} for ${eventId}: ${outcome.attempts.map(a => `${a.tier}=${a.outcome}`).join(', ') || 'no topic'}`)
    }
  }
  catch (error) {
    console.error(`[examples] lookup failed for ${eventId}: ${(error as Error).message}`)
    outcome = AI_FAILED
  }
  await settle(eventId, lectureId, outcome)
}

/** Escalates requests of a lecture that have been pending for too long (lost lookups). */
export async function escalateStaleExamples(lectureId: string) {
  const { feedbackEvents } = schema
  const stale = await useDb().select({ id: feedbackEvents.id }).from(feedbackEvents).where(and(
    eq(feedbackEvents.lectureId, lectureId),
    eq(feedbackEvents.exampleStatus, 'pending'),
    lt(feedbackEvents.createdAt, new Date(Date.now() - EXAMPLE_STALE_MS)),
  ))
  for (const { id } of stale) await settle(id, lectureId, ESCALATED)
}
