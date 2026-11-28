import type { H3Event } from 'h3'
import type { User } from '#auth-utils'
import { and, eq } from 'drizzle-orm'
import type { CourseRow, LectureRow } from '../database/schema'
import { parseTopic } from '../../shared/types/realtime'

export interface CourseAccess {
  course: CourseRow
  isOwner: boolean
  isEnrolled: boolean
}

/** Pure access lookup (no event), shared by REST guards and WebSocket topic authorisation. */
export async function getCourseAccess(user: Pick<User, 'id'>, courseId: string): Promise<CourseAccess | null> {
  const db = useDb()
  const { courses, enrollments } = schema
  const [row] = await db
    .select({ course: courses, enrolledUser: enrollments.userId })
    .from(courses)
    .leftJoin(enrollments, and(eq(enrollments.courseId, courses.id), eq(enrollments.userId, user.id)))
    .where(eq(courses.id, courseId))
    .limit(1)
  if (!row) return null
  return { course: row.course, isOwner: row.course.ownerId === user.id, isEnrolled: row.enrolledUser !== null }
}

export interface LectureAccess extends CourseAccess {
  lecture: LectureRow
}

export async function getLectureAccess(user: Pick<User, 'id'>, lectureId: string): Promise<LectureAccess | null> {
  const [lecture] = await useDb().select().from(schema.lectures).where(eq(schema.lectures.id, lectureId)).limit(1)
  if (!lecture) return null
  const access = await getCourseAccess(user, lecture.courseId)
  return access && { ...access, lecture }
}

/** `owner`: course owner. `member`: owner or enrolled. `student`: enrolled (not the owner). */
export type AccessMode = 'owner' | 'member' | 'student'

export function allows(access: CourseAccess, mode: AccessMode) {
  switch (mode) {
    case 'owner': return access.isOwner
    case 'member': return access.isOwner || access.isEnrolled
    case 'student': return access.isEnrolled && !access.isOwner
  }
}

function deny(found: boolean, what: string): never {
  if (!found) throw apiError(404, 'not_found', `${what} not found`)
  throw apiError(403, 'forbidden', `No access to this ${what.toLowerCase()}`)
}

export async function requireCourseOwner(event: H3Event, courseId: string) {
  const user = await requireUser(event)
  const access = await getCourseAccess(user, courseId)
  if (!access || !allows(access, 'owner')) deny(!!access, 'Course')
  return { user, ...access }
}

export async function requireCourseMember(event: H3Event, courseId: string) {
  const user = await requireUser(event)
  const access = await getCourseAccess(user, courseId)
  if (!access || !allows(access, 'member')) deny(!!access, 'Course')
  return { user, ...access }
}

export async function requireLectureAccess(event: H3Event, lectureId: string, mode: AccessMode) {
  const user = await requireUser(event)
  const access = await getLectureAccess(user, lectureId)
  if (!access || !allows(access, mode)) deny(!!access, 'Lecture')
  return { user, ...access }
}

/** WebSocket topic authorisation, see `shared/types/realtime.ts` for the topic list. */
export async function canSubscribe(user: Pick<User, 'id'>, topic: string) {
  const parsed = parseTopic(topic)
  if (!parsed) return false
  if (parsed.kind === 'course' || parsed.kind === 'courseDecks') {
    const access = await getCourseAccess(user, parsed.id)
    return !!access && allows(access, parsed.kind === 'course' ? 'member' : 'owner')
  }
  const access = await getLectureAccess(user, parsed.id)
  if (!access) return false
  return allows(access, parsed.kind === 'lectureFeedback' ? 'owner' : 'member')
}
