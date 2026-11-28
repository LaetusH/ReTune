import { and, eq } from 'drizzle-orm'
import { answerQuestionSchema, questionParamsSchema } from '#shared/schemas/feedback'
import type { FeedbackEvent } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

export default defineEventHandler(async (event): Promise<FeedbackEvent> => {
  const { id, eventId } = await getValidatedRouterParams(event, validateWith(questionParamsSchema))
  const { lecture } = await requireLectureAccess(event, id, 'owner')
  await readValidatedBody(event, validateWith(answerQuestionSchema))
  const db = useDb()
  const { feedbackEvents } = schema
  const match = and(eq(feedbackEvents.id, eventId), eq(feedbackEvents.lectureId, lecture.id), eq(feedbackEvents.type, 'question'))

  const [row] = await db.select().from(feedbackEvents).where(match).limit(1)
  if (!row) throw apiError(404, 'not_found', 'Question not found')
  if (row.answeredAt) return toFeedbackEvent(row)

  const answeredAt = new Date()
  await db.update(feedbackEvents).set({ answeredAt }).where(match)
  publish(topics.lectureFeedback(lecture.id), {
    type: 'question.answered',
    lectureId: lecture.id,
    eventId,
    answeredAt: answeredAt.toISOString(),
  })
  return toFeedbackEvent({ ...row, answeredAt })
})
