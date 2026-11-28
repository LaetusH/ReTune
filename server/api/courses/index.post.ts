import { eq } from 'drizzle-orm'
import { createCourseSchema } from '#shared/schemas/course'
import type { CourseSummary } from '#shared/types/domain'

export default defineEventHandler(async (event): Promise<CourseSummary> => {
  const user = await requireRole(event, 'lecturer')
  const { title } = await readValidatedBody(event, validateWith(createCourseSchema))
  const course = await createCourse(user.id, title)
  const [owner] = await useDb().select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, user.id))
  setResponseStatus(event, 201)
  return toCourseSummary(course, owner?.name ?? user.name, null, true)
})
