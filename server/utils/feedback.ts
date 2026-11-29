import type { FeedbackEvent, FeedbackSignal } from '../../shared/types/domain'
import type { FeedbackEventRow } from '../database/schema'

/** One signal of each type per student and lecture every 20 s. */
export const SIGNAL_COOLDOWN_MS = 20_000
export const signalCooldown = createRateLimiter({ limit: 1, windowMs: SIGNAL_COOLDOWN_MS })

/** At most 3 questions per student and lecture per minute. */
export const questionLimiter = createRateLimiter({ limit: 3, windowMs: 60_000 })

export function signalKey(userId: string, lectureId: string, type: FeedbackSignal) {
  return `${userId}:${lectureId}:${type}`
}

export function toFeedbackEvent(row: FeedbackEventRow): FeedbackEvent {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    deckId: row.deckId,
    slideIndex: row.slideIndex,
    text: row.text,
    answeredAt: row.answeredAt?.toISOString() ?? null,
    moderation: row.moderation,
    moderationReason: row.moderationReason,
    moderationSource: row.moderationSource,
    example: toFeedbackExample(row),
    questionGroupId: row.questionGroupId,
    createdAt: row.createdAt.toISOString(),
  }
}
