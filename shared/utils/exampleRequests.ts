import type { FeedbackEvent } from '../types/domain'

type RequestLike = Pick<FeedbackEvent, 'type'> & Partial<Pick<FeedbackEvent, 'example' | 'slideIndex' | 'deckId'>>

/**
 * A "Need an example" request for the lecturer: passed on (no trustworthy AI example found), or the
 * student asked the lecturer after the AI example did not help.
 */
export function isEscalatedExampleRequest(event: RequestLike) {
  return event.type === 'need_example' && (event.example?.status === 'escalated' || !!event.example?.lecturerRequestedAt)
}

/** Requests passed on for the same slide (of the same deck) are shown, counted and answered as one. */
export function exampleRequestSlideKey(event: Pick<RequestLike, 'slideIndex' | 'deckId'>) {
  return `slide:${event.deckId ?? '-'}:${event.slideIndex ?? '-'}`
}
