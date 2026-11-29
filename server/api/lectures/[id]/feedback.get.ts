import { and, asc, count, eq, gte } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import { feedbackQuerySchema } from '#shared/schemas/feedback'
import type { FeedbackList } from '#shared/types/domain'

/** Lecturer: initial load and re-sync after a reconnect (`?since=` ISO timestamp). */
export default defineEventHandler(async (event): Promise<FeedbackList> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { lecture } = await requireLectureAccess(event, id, 'owner')
  const { since } = await getValidatedQuery(event, validateWith(feedbackQuerySchema))
  await escalateStaleExamples(lecture.id)
  const db = useDb()
  const { feedbackEvents, enrollments } = schema

  const where = since
    ? and(eq(feedbackEvents.lectureId, lecture.id), gte(feedbackEvents.createdAt, new Date(since)))
    : eq(feedbackEvents.lectureId, lecture.id)

  const [rows, [enrolled], groups] = await Promise.all([
    db.select().from(feedbackEvents).where(where).orderBy(asc(feedbackEvents.createdAt), asc(feedbackEvents.id)),
    db.select({ value: count() }).from(enrollments).where(eq(enrollments.courseId, lecture.courseId)),
    listQuestionGroups(lecture.id),
  ])

  return { events: rows.map(toFeedbackEvent), groups, enrolled: enrolled?.value ?? 0, serverTime: Date.now() }
})
