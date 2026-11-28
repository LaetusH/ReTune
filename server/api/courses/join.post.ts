import { eq } from 'drizzle-orm'
import { joinCourseSchema } from '#shared/schemas/course'
import type { CourseSummary } from '#shared/types/domain'

/** Idempotent: joining twice returns the course again. */
export default defineEventHandler(async (event): Promise<CourseSummary> => {
  const user = await requireRole(event, 'student')
  const { code } = await readValidatedBody(event, validateWith(joinCourseSchema))
  const db = useDb()
  const { courses, enrollments, users } = schema

  const [row] = await db
    .select({ course: courses, ownerName: users.name })
    .from(courses)
    .innerJoin(users, eq(users.id, courses.ownerId))
    .where(eq(courses.joinCode, code))
    .limit(1)
  if (!row) throw apiError(404, 'invalid_join_code', 'No course with this join code')

  await db.insert(enrollments).ignore().values({ courseId: row.course.id, userId: user.id })

  const live = await liveLecturesFor([row.course.id])
  return toCourseSummary(row.course, row.ownerName, live.get(row.course.id) ?? null, false)
})
