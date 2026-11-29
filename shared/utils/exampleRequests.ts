import type { FeedbackEvent } from '../types/domain'

type RequestLike = Pick<FeedbackEvent, 'type'> & Partial<Pick<FeedbackEvent, 'example' | 'slideIndex'>>

/** A "Need an example" request passed on to the lecturer (no trustworthy AI example found). */
export function isEscalatedExampleRequest(event: RequestLike) {
  return event.type === 'need_example' && event.example?.status === 'escalated'
}

/** Requests passed on for the same slide are shown, counted and answered as one. */
export function exampleRequestSlideKey(event: Pick<RequestLike, 'slideIndex'>) {
  return `slide:${event.slideIndex ?? '-'}`
}
