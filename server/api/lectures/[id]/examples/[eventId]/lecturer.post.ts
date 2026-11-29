import { and, eq, isNull } from 'drizzle-orm'
import { questionParamsSchema } from '#shared/schemas/feedback'
import type { ExampleState } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

/**
 * Student: the AI example did not help, ask the lecturer for one (idempotent). The request then
 * shows up with the passed-on example requests of its slide and can be marked answered there.
 */
export default defineEventHandler(async (event): Promise<ExampleState> => {
  const { id, eventId } = await getValidatedRouterParams(event, validateWith(questionParamsSchema))
  const { user, lecture } = await requireLectureAccess(event, id, 'student')
  if (lecture.status !== 'live') throw apiError(409, 'not_live', 'The lecture is not live')

  const { feedbackEvents } = schema
  const own = and(
    eq(feedbackEvents.id, eventId),
    eq(feedbackEvents.lectureId, lecture.id),
    eq(feedbackEvents.userId, user.id),
    eq(feedbackEvents.type, 'need_example'),
  )
  const [row] = await useDb().select().from(feedbackEvents).where(own).limit(1)
  // Only an AI example can be "not enough"; other states already went to the lecturer (or nowhere).
  if (!row || row.exampleStatus !== 'ready') throw apiError(404, 'not_found', 'Example not found')

  const [result] = await useDb().update(feedbackEvents).set({ exampleLecturerRequestedAt: new Date() })
    .where(and(own, isNull(feedbackEvents.exampleLecturerRequestedAt)))
  const [updated] = await useDb().select().from(feedbackEvents).where(eq(feedbackEvents.id, eventId))
  const example = toFeedbackExample(updated!)!
  if (result.affectedRows) {
    publish(topics.lectureFeedback(lecture.id), { type: 'example.updated', lectureId: lecture.id, eventId, example })
  }
  return { eventId, example }
})
