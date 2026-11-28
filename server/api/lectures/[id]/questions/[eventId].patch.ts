import { and, eq, inArray } from 'drizzle-orm'
import { questionParamsSchema, updateQuestionSchema } from '#shared/schemas/feedback'
import type { FeedbackEvent } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

/**
 * Lecturer: `{ answered: true }` and/or `{ moderation }` (overrides the AI) for questions;
 * `{ answered: true }` also for example requests passed on to the lecturer (escalated need_example).
 */
export default defineEventHandler(async (event): Promise<FeedbackEvent> => {
  const { id, eventId } = await getValidatedRouterParams(event, validateWith(questionParamsSchema))
  const { lecture } = await requireLectureAccess(event, id, 'owner')
  const input = await readValidatedBody(event, validateWith(updateQuestionSchema))
  const db = useDb()
  const { feedbackEvents } = schema
  const match = and(eq(feedbackEvents.id, eventId), eq(feedbackEvents.lectureId, lecture.id), inArray(feedbackEvents.type, ['question', 'need_example']))

  const [row] = await db.select().from(feedbackEvents).where(match).limit(1)
  if (!row) throw apiError(404, 'not_found', 'Question not found')
  if (row.type === 'need_example' && (row.exampleStatus !== 'escalated' || input.moderation)) {
    throw apiError(404, 'not_found', 'Question not found')
  }
  const topic = topics.lectureFeedback(lecture.id)
  let updated = row

  if (input.answered && !row.answeredAt) {
    const answeredAt = new Date()
    await db.update(feedbackEvents).set({ answeredAt }).where(match)
    updated = { ...updated, answeredAt }
    publish(topic, { type: 'question.answered', lectureId: lecture.id, eventId, answeredAt: answeredAt.toISOString() })
  }

  if (input.moderation && (row.moderation !== input.moderation || row.moderationSource !== 'lecturer')) {
    const moderation = { moderation: input.moderation, moderationReason: null, moderationSource: 'lecturer' as const }
    await db.update(feedbackEvents).set(moderation).where(match)
    updated = { ...updated, ...moderation }
    publish(topic, { type: 'question.moderated', lectureId: lecture.id, eventId, ...moderation })
  }

  return toFeedbackEvent(updated)
})
