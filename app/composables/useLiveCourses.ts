import type { Ref } from 'vue'
import { topics } from '#shared/types/realtime'

interface LiveTrackable {
  id: string
  liveLecture: string | null
}

/**
 * Keeps `liveLecture` of each course up to date from `course:{id}` pushes.
 * `refresh` re-fetches over REST after a reconnect (pushes are not replayed).
 */
export function useLiveCourses(courses: Ref<LiveTrackable[] | null | undefined>, refresh?: () => unknown) {
  const realtime = useRealtime()
  const offs = new Map<string, () => void>()

  function sync(ids: string[]) {
    for (const [id, off] of offs) {
      if (!ids.includes(id)) {
        off()
        offs.delete(id)
      }
    }
    for (const id of ids) {
      if (offs.has(id)) continue
      offs.set(id, realtime.subscribe(topics.course(id), (message) => {
        const course = courses.value?.find(c => c.id === id)
        if (!course) return
        if (message.type === 'lecture.started') course.liveLecture = message.lectureId
        if (message.type === 'lecture.ended' && course.liveLecture === message.lectureId) course.liveLecture = null
      }))
    }
  }

  if (import.meta.client) {
    watch(() => (courses.value ?? []).map(c => c.id), sync, { immediate: true })
    if (refresh) realtime.onReconnect(() => refresh())
    onScopeDispose(() => sync([]))
  }
}
