import { count, desc, eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import type { CourseDetail } from '#shared/types/domain'

const RECENT_LECTURES = 20

export default defineEventHandler(async (event): Promise<CourseDetail> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { course, isOwner } = await requireCourseMember(event, id)
  const db = useDb()
  const { users, decks, lectures, enrollments } = schema

  const [owner] = await db.select({ name: users.name }).from(users).where(eq(users.id, course.ownerId))
  const live = await liveLecturesFor([course.id])
  const summary = toCourseSummary(course, owner?.name ?? '', live.get(course.id) ?? null, isOwner)

  if (!isOwner) return { ...summary, isOwner }

  const [deckRows, lectureRows, [students]] = await Promise.all([
    db.select().from(decks).where(eq(decks.courseId, course.id)).orderBy(desc(decks.createdAt), desc(decks.id)),
    db.select().from(lectures).where(eq(lectures.courseId, course.id)).orderBy(desc(lectures.startedAt), desc(lectures.id)).limit(RECENT_LECTURES),
    db.select({ value: count() }).from(enrollments).where(eq(enrollments.courseId, course.id)),
  ])

  return {
    ...summary,
    isOwner,
    decks: deckRows.map(toDeckInfo),
    lectures: lectureRows.map(toLectureSummary),
    studentCount: students?.value ?? 0,
  }
})
