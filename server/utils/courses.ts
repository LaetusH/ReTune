import type { User } from '#auth-utils'
import { and, desc, eq, inArray } from 'drizzle-orm'
import type { CourseSummary, DeckInfo, LectureSummary } from '../../shared/types/domain'
import type { CourseRow, DeckRow, LectureRow } from '../database/schema'

const MAX_JOIN_CODE_ATTEMPTS = 10

export async function createCourse(ownerId: string, title: string) {
  const db = useDb()
  for (let attempt = 0; attempt < MAX_JOIN_CODE_ATTEMPTS; attempt++) {
    const id = ulid()
    const joinCode = generateJoinCode()
    try {
      await db.insert(schema.courses).values({ id, title, joinCode, ownerId })
      const [course] = await db.select().from(schema.courses).where(eq(schema.courses.id, id))
      return course!
    }
    catch (error) {
      // Join code collision: retry with a new code.
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') continue
      throw error
    }
  }
  throw new Error('Could not generate a unique join code')
}

/** Live lecture id per course id. */
export async function liveLecturesFor(courseIds: string[]) {
  const map = new Map<string, string>()
  if (!courseIds.length) return map
  const rows = await useDb()
    .select({ id: schema.lectures.id, courseId: schema.lectures.courseId })
    .from(schema.lectures)
    .where(and(inArray(schema.lectures.courseId, courseIds), eq(schema.lectures.status, 'live')))
  for (const row of rows) map.set(row.courseId, row.id)
  return map
}

export function toCourseSummary(course: CourseRow, ownerName: string, liveLecture: string | null, isOwner: boolean): CourseSummary {
  return {
    id: course.id,
    title: course.title,
    ownerName,
    liveLecture,
    ...(isOwner ? { joinCode: course.joinCode } : {}),
  }
}

/** Lecturer: owned courses. Student: enrolled courses. Newest first. */
export async function listCoursesFor(user: User): Promise<CourseSummary[]> {
  const db = useDb()
  const { courses, enrollments, users } = schema
  const base = db
    .select({ course: courses, ownerName: users.name })
    .from(courses)
    .innerJoin(users, eq(users.id, courses.ownerId))
    .$dynamic()

  const rows = user.role === 'lecturer'
    ? await base.where(eq(courses.ownerId, user.id)).orderBy(desc(courses.createdAt), desc(courses.id))
    : await base
        .innerJoin(enrollments, and(eq(enrollments.courseId, courses.id), eq(enrollments.userId, user.id)))
        .orderBy(desc(enrollments.createdAt), desc(courses.id))

  const live = await liveLecturesFor(rows.map(r => r.course.id))
  return rows.map(r => toCourseSummary(r.course, r.ownerName, live.get(r.course.id) ?? null, r.course.ownerId === user.id))
}

export function toDeckInfo(deck: DeckRow): DeckInfo {
  return {
    id: deck.id,
    title: deck.title,
    pageCount: deck.pageCount,
    sizeBytes: deck.sizeBytes,
    topic: toDeckTopic(deck),
    proofread: toDeckProofread(deck),
    revision: deck.revision,
    used: deck.usedAt !== null,
    createdAt: deck.createdAt.toISOString(),
  }
}

export function toLectureSummary(lecture: LectureRow): LectureSummary {
  return {
    id: lecture.id,
    title: lecture.title,
    status: lecture.status,
    startedAt: lecture.startedAt.toISOString(),
    endedAt: lecture.endedAt?.toISOString() ?? null,
  }
}
