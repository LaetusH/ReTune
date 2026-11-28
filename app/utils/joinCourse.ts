import type { CourseSummary } from '#shared/types/domain'

/**
 * Enrols the current student and returns where to go: the live lecture, otherwise the
 * course. During SSR pass `useRequestFetch()`, which forwards the session cookie.
 */
export async function joinCourse(code: string, fetch: typeof $fetch = $fetch) {
  const course = await fetch<CourseSummary>('/api/courses/join', { method: 'POST', body: { code } })
  return course.liveLecture ? `/lectures/${course.liveLecture}` : `/courses/${course.id}`
}
