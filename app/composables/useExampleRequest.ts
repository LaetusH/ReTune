import type { ExampleState, FeedbackEvent } from '#shared/types/domain'

const POLL_INTERVAL_MS = 2_000
/** The server escalates lost lookups after ~90 s; stop polling well after that. */
const POLL_MAX_MS = 5 * 60_000

/**
 * Student side of "Need an example": tracks the latest request and polls its state while the
 * server looks for an example (`pending`), until it is `ready` or passed on to the lecturer.
 */
export function useExampleRequest(lectureId: MaybeRefOrGetter<string>) {
  const { t } = useI18n()
  const toast = useToast()
  const apiError = useApiError()
  const current = ref<ExampleState | null>(null)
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
    if (current.value?.example?.status !== 'pending') return
    if (Date.now() - startedAt > POLL_MAX_MS) return
    timer = setTimeout(poll, POLL_INTERVAL_MS)
  }

  async function poll() {
    const tracked = current.value
    if (!tracked) return
    try {
      const state = await $fetch<ExampleState>(`/api/lectures/${toValue(lectureId)}/examples/${tracked.eventId}`)
      // A newer request may have replaced this one meanwhile.
      if (current.value?.eventId === state.eventId) {
        current.value = state
        notifyFailure(state)
      }
    }
    catch (error) {
      const code = apiErrorData(error).code
      if (code === 'not_found' || code === 'forbidden' || code === 'unauthorized') {
        apiError.notify(error)
        current.value = null
        return
      }
      // Network hiccup: keep polling until the deadline.
    }
    schedule()
  }

  /** Starts tracking a just-created need_example event. */
  function track(event: Pick<FeedbackEvent, 'id' | 'example'>) {
    startedAt = Date.now()
    current.value = { eventId: event.id, example: event.example }
    notifyFailure(current.value)
    schedule()
  }

  function dismiss() {
    stop()
    current.value = null
  }

  onScopeDispose(stop)
  return { current, track, dismiss }
}
