import { and, eq } from 'drizzle-orm'
import { questionParamsSchema } from '#shared/schemas/feedback'
import type { ExampleState } from '#shared/types/domain'

/** Student: state of their own "Need an example" request (polled while `pending`). */
export default defineEventHandler(async (event): Promise<ExampleState> => {
  const { id, eventId } = await getValidatedRouterParams(event, validateWith(questionParamsSchema))
  const { user, lecture } = await requireLectureAccess(event, id, 'student')
  await escalateStaleExamples(lecture.id)

  const { feedbackEvents } = schema
  const [row] = await useDb().select().from(feedbackEvents).where(and(
    eq(feedbackEvents.id, eventId),
    eq(feedbackEvents.lectureId, lecture.id),
    // Other students' requests do not exist for this student.
    eq(feedbackEvents.userId, user.id),
    eq(feedbackEvents.type, 'need_example'),
  )).limit(1)
  if (!row) throw apiError(404, 'not_found', 'Example request not found')

  setResponseHeader(event, 'cache-control', 'no-store')
  return { eventId: row.id, example: toFeedbackExample(row) }
})
