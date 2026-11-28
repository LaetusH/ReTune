import type { FeedbackEvent } from '../types/domain'

/**
 * A question still `pending` after this long is shown anyway (fail open): the server gives up on the
 * AI well before, so this only covers a classification lost to a server restart.
 */
export const MODERATION_PENDING_MAX_MS = 30_000

/**
 * `visible` (on-topic) and `administrative`: shown by default, in separate sections.
 * The others only appear with "show all".
 */
export type QuestionVisibility = 'visible' | 'administrative' | 'pending' | 'low_value' | 'spam'

type ModeratedQuestion = Pick<FeedbackEvent, 'moderation' | 'createdAt'>

export function questionVisibility(question: ModeratedQuestion, now: number): QuestionVisibility {
  switch (question.moderation) {
    case 'administrative':
    case 'low_value':
    case 'spam':
      return question.moderation
    case 'pending':
      return now - Date.parse(question.createdAt) < MODERATION_PENDING_MAX_MS ? 'pending' : 'visible'
    default:
      // `useful`, or rows from before moderation existed.
      return 'visible'
  }
}

/** Shown without "show all" (on-topic or administrative). */
export function isQuestionVisible(question: ModeratedQuestion, now: number) {
  const visibility = questionVisibility(question, now)
  return visibility === 'visible' || visibility === 'administrative'
}
