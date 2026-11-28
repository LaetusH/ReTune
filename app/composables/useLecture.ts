import type { LectureState } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

/**
 * Loads a lecture's state and keeps `status`, `currentSlide` and `deck` in sync
 * with pushes on `lecture:{id}:slides`. Re-fetches after a reconnect.
 */
export async function useLecture(lectureId: MaybeRefOrGetter<string>) {
  const id = computed(() => toValue(lectureId))
  const fetched = await useFetch<LectureState>(() => `/api/lectures/${id.value}`, { deep: true })
  const { data: lecture, refresh } = fetched
  const realtime = useRealtime()

  if (import.meta.client) {
    realtime.subscribe(topics.lectureSlides(id.value), (message) => {
      if (!lecture.value) return
      if (message.type === 'lecture.ended') {
        lecture.value.status = 'ended'
        lecture.value.endedAt ??= new Date().toISOString()
      }
      if (message.type === 'slide.changed') lecture.value.currentSlide = message.index
      if (message.type === 'deck.changed') {
        lecture.value.deck = message.deck
        lecture.value.currentSlide = message.index
      }
    })
    realtime.onReconnect(() => refresh())
  }

  return fetched
}
