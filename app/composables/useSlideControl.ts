import { topics } from '#shared/types/realtime'
import { clampSlide } from '#shared/utils/slides'

export interface SlideControlOptions {
  /** Current slide from the loaded lecture state (also re-read when it changes, e.g. on deck.changed). */
  initial: MaybeRefOrGetter<number>
  pageCount: MaybeRefOrGetter<number>
  /** Sends the new index; defaults to `PUT /api/lectures/:id/slide` (injectable for tests). */
  request?: (index: number) => Promise<{ index: number }>
}

/**
 * Slide navigation for one lecture: optimistic `index`, REST as the only write
 * path, the server as the source of truth.
 *
 * - At most one `PUT /slide` is in flight; newer targets are coalesced and sent
 *   after it returns, so the server applies them in order.
 * - When nothing is pending, `slide.changed` pushes (e.g. from the other window)
 *   set the index directly; while pending, the final response wins.
 */
export function useSlideControl(lectureId: MaybeRefOrGetter<string>, options: SlideControlOptions) {
  const apiError = useApiError()
  const realtime = useRealtime()

  const index = ref(toValue(options.initial))
  const pageCount = computed(() => toValue(options.pageCount))
  const request = options.request ?? ((index: number) => $fetch<{ index: number }>(`/api/lectures/${toValue(lectureId)}/slide`, {
    method: 'PUT',
    body: { index },
  }))
  let confirmed = index.value
  let inFlight = false
  let desired: number | null = null

  const idle = () => !inFlight && desired === null

  async function flush() {
    if (inFlight || desired === null) return
    const target = desired
    desired = null
    inFlight = true
    try {
      const res = await request(target)
      confirmed = res.index
      if (desired === null) index.value = res.index
    }
    catch (error) {
      if (desired === null) index.value = confirmed
      apiError.notify(error)
    }
    finally {
      inFlight = false
      void flush()
    }
  }

  function goTo(target: number) {
    const next = clampSlide(target, pageCount.value)
    if (next === index.value && idle()) return
    index.value = next
    desired = next
    void flush()
  }

  const next = () => goTo(index.value + 1)
  const prev = () => goTo(index.value - 1)
  const first = () => goTo(0)
  const last = () => goTo(pageCount.value - 1)

  // External resets (initial load, deck.changed) when we are not mid-request.
  watch(() => toValue(options.initial), (value) => {
    confirmed = value
    if (idle()) index.value = value
  })

  realtime.subscribe(topics.lectureSlides(toValue(lectureId)), (message) => {
    if (message.type === 'slide.changed' || message.type === 'deck.changed') {
      confirmed = message.index
      if (idle()) index.value = message.index
    }
  })

  return { index: readonly(index), pageCount, next, prev, goTo, first, last }
}

export type SlideControl = ReturnType<typeof useSlideControl>
