import type { ExampleState, FeedbackEvent, PreviousExamples } from '#shared/types/domain'

const POLL_INTERVAL_MS = 2_000
/** The server escalates lost lookups after ~90 s; stop polling well after that. */
const POLL_MAX_MS = 5 * 60_000

/** An example shown to the student; `earlier`: given before and shown again. */
export interface ShownExample extends ExampleState {
  earlier: boolean
}

/** The slide the shown examples are for. */
export interface ExampleSlide {
  deckId: string | null
  slideIndex: number
}

/**
 * Student side of "Need an example": the examples shown for one slide (newest first). Requests are
 * polled while the server looks for an example (`pending`), until `ready` or passed on to the lecturer.
 * `showPrevious` brings back the examples the student already got for a slide, before asking for another.
 */
export function useExampleRequest(lectureId: MaybeRefOrGetter<string>) {
  const { t } = useI18n()
  const toast = useToast()
  const apiError = useApiError()
  const shown = ref<ShownExample[]>([])
  const slide = ref<ExampleSlide | null>(null)
  const pending = computed(() => shown.value.some(e => e.example?.status === 'pending'))
  let timer: ReturnType<typeof setTimeout> | null = null
  let startedAt = 0

  /** No API key or a failing AI service: an error for the student (the lecturer still gets the request). */
  function notifyFailure(state: ExampleState) {
    const reason = state.example?.status === 'escalated' ? state.example.reason : null
    if (!reason) return
    toast.add({
      title: t(`feedback.example.reasons.${reason}`),
      description: t('feedback.example.passedOn'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  }

  function stop() {
    if (timer) clearTimeout(timer)
    timer = null
  }

  function schedule() {
    stop()
    if (!pending.value) return
    if (Date.now() - startedAt > POLL_MAX_MS) return
    timer = setTimeout(poll, POLL_INTERVAL_MS)
  }

  async function poll() {
    const waiting = shown.value.filter(e => e.example?.status === 'pending')
    for (const tracked of waiting) {
      try {
        const state = await $fetch<ExampleState>(`/api/lectures/${toValue(lectureId)}/examples/${tracked.eventId}`)
        // It may have been closed meanwhile.
        const entry = shown.value.find(e => e.eventId === state.eventId)
        if (entry) {
          entry.example = state.example
          notifyFailure(state)
        }
      }
      catch (error) {
        const code = apiErrorData(error).code
        if (code === 'not_found' || code === 'forbidden' || code === 'unauthorized') {
          apiError.notify(error)
          shown.value = shown.value.filter(e => e.eventId !== tracked.eventId)
        }
        // Network hiccup: keep polling until the deadline.
      }
    }
    schedule()
  }

  /** True if examples for this slide are on screen. */
  function isShowing(target: ExampleSlide) {
    return shown.value.length > 0 && slide.value?.deckId === target.deckId && slide.value.slideIndex === target.slideIndex
  }

  /** Adds a just-created need_example event on top (replacing examples of another slide). */
  function track(event: Pick<FeedbackEvent, 'id' | 'example' | 'deckId' | 'slideIndex'>) {
    const target = { deckId: event.deckId, slideIndex: event.slideIndex ?? 0 }
    if (!isShowing(target)) shown.value = []
    slide.value = target
    startedAt = Date.now()
    const state = { eventId: event.id, example: event.example, earlier: false }
    shown.value = [state, ...shown.value.filter(e => e.eventId !== event.id)]
    notifyFailure(state)
    schedule()
  }

  /**
   * Shows the examples the student already got for a slide (null: the current one). Resolves to
   * false if there are none (or loading failed), so the caller requests a new one instead.
   */
  async function showPrevious(slideIndex: number | null) {
    try {
      const res = await $fetch<PreviousExamples>(`/api/lectures/${toValue(lectureId)}/examples`, {
        query: slideIndex === null ? {} : { slideIndex },
      })
      if (!res.examples.length) return false
      slide.value = { deckId: res.deckId, slideIndex: res.slideIndex }
      shown.value = res.examples.map(e => ({ ...e, earlier: e.example?.status !== 'pending' }))
      startedAt = Date.now()
      schedule()
      return true
    }
    catch {
      return false
    }
  }

  /** Event id of an "Ask my lecturer" in flight. */
  const askingLecturer = ref<string | null>(null)

  /** The AI example did not help: asks the lecturer for one (shown with the example requests). */
  async function askLecturer(eventId: string) {
    if (askingLecturer.value) return
    askingLecturer.value = eventId
    try {
      const state = await $fetch<ExampleState>(`/api/lectures/${toValue(lectureId)}/examples/${eventId}/lecturer`, { method: 'POST' })
      const entry = shown.value.find(e => e.eventId === state.eventId)
      if (entry) entry.example = state.example
    }
    catch (error) {
      apiError.notify(error)
    }
    finally {
      askingLecturer.value = null
    }
  }

  /** Closes one example (or all without an id). */
  function dismiss(eventId?: string) {
    shown.value = eventId ? shown.value.filter(e => e.eventId !== eventId) : []
    if (!pending.value) stop()
  }

  onScopeDispose(stop)
  return { shown, slide, pending, isShowing, track, showPrevious, askLecturer, askingLecturer, dismiss }
}
