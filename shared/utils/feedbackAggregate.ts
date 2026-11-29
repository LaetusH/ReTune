import type { FeedbackEvent, FeedbackSignal } from '../types/domain'
import { FEEDBACK_SIGNALS } from '../types/domain'
import { isQuestionVisible } from './questionModeration'
import { exampleRequestSlideKey, isEscalatedExampleRequest } from './exampleRequests'

export const FEEDBACK_WINDOW_MS = 120_000

export interface FeedbackAggregate {
  /** Distinct students per signal within the window. */
  counts: Record<FeedbackSignal, number>
  /** Distinct students with any feedback (signals or questions) within the window. */
  activeStudents: number
  /** Enrolled students, when known. */
  enrolled: number | null
  /**
   * Pace balance from -1 (everyone "too slow") to +1 (everyone "too fast");
   * 0 when nobody signalled pace.
   */
  balance: number
  /**
   * Unanswered questions the lecturer sees by default (not windowed; filtered ones excluded; similar
   * questions of one group count once), plus slides with unanswered example requests passed on to the
   * lecturer (several requests on one slide count once).
   */
  openQuestions: number
  /** "Need an example" in detail, see `ExampleSummary`. */
  examples: ExampleSummary
}

export interface ExampleSummary {
  /** Requests within the window (a student may send several). */
  recentRequests: number
  /**
   * Students within the window by their latest request: shown an AI example, waiting for the
   * lecturer (passed on or asked for after the AI example, unanswered), or still being looked up.
   */
  ai: number
  lecturer: number
  pending: number
  /** Requests in the whole lecture (all events given). */
  total: number
}

type AggregatableEvent = Pick<FeedbackEvent, 'userId' | 'type' | 'createdAt' | 'answeredAt'>
  & Partial<Pick<FeedbackEvent, 'moderation' | 'example' | 'questionGroupId' | 'slideIndex' | 'deckId'>>

/**
 * Aggregates feedback relative to `now` (server-aligned ms). An event counts if
 * its age is below `windowMs`; events from the "future" (clock skew) count too.
 */
export function aggregate(
  events: readonly AggregatableEvent[],
  now: number,
  windowMs = FEEDBACK_WINDOW_MS,
  enrolled: number | null = null,
): FeedbackAggregate {
  const perSignal = Object.fromEntries(FEEDBACK_SIGNALS.map(s => [s, new Set<string>()])) as Record<FeedbackSignal, Set<string>>
  const active = new Set<string>()
  let openQuestions = 0
  const openGroups = new Set<string>()
  const openExampleSlides = new Set<string>()
  /** Latest need_example per student within the window (events are not assumed sorted). */
  const latestExample = new Map<string, AggregatableEvent>()
  let recentRequests = 0
  let totalRequests = 0

  for (const event of events) {
    if (event.type === 'question' && !event.answeredAt
      && isQuestionVisible({ moderation: event.moderation ?? null, createdAt: event.createdAt }, now)) {
      if (!event.questionGroupId) openQuestions++
      else openGroups.add(event.questionGroupId)
    }
    if (isEscalatedExampleRequest(event) && !event.answeredAt) openExampleSlides.add(exampleRequestSlideKey(event))
    if (event.type === 'need_example') totalRequests++
    const age = now - Date.parse(event.createdAt)
    if (!(age < windowMs)) continue
    if (event.type === 'need_example') {
      recentRequests++
      const latest = latestExample.get(event.userId)
      if (!latest || latest.createdAt < event.createdAt) latestExample.set(event.userId, event)
    }
    active.add(event.userId)
    if (event.type !== 'question') perSignal[event.type].add(event.userId)
  }

  const counts = Object.fromEntries(FEEDBACK_SIGNALS.map(s => [s, perSignal[s].size])) as Record<FeedbackSignal, number>
  const pace = counts.too_fast + counts.too_slow
  const examples: ExampleSummary = { recentRequests, ai: 0, lecturer: 0, pending: 0, total: totalRequests }
  for (const event of latestExample.values()) {
    if (isEscalatedExampleRequest(event)) {
      if (!event.answeredAt) examples.lecturer++
    }
    else if (event.example?.status === 'ready') examples.ai++
    else if (event.example?.status === 'pending') examples.pending++
  }
  return {
    counts,
    activeStudents: active.size,
    enrolled,
    balance: pace ? (counts.too_fast - counts.too_slow) / pace : 0,
    openQuestions: openQuestions + openGroups.size + openExampleSlides.size,
    examples,
  }
}
