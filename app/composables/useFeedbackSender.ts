import type { FeedbackCreated, FeedbackSignal, FeedbackType } from '#shared/types/domain'
import { canReferenceSlide } from '#shared/schemas/feedback'
import { FEEDBACK_SIGNALS } from '#shared/types/domain'

/**
 * Student side: sends signals/questions and tracks per-signal cooldowns
 * (seconds remaining), seeded from the server's `cooldown`/`retryAfter`.
 */
export function useFeedbackSender(lectureId: MaybeRefOrGetter<string>) {
  const { t } = useI18n()
  const toast = useToast()
  const apiError = useApiError()

  const until = reactive<Record<FeedbackSignal, number>>(Object.fromEntries(FEEDBACK_SIGNALS.map(s => [s, 0])) as Record<FeedbackSignal, number>)
  const now = ref(Date.now())
  /** Requests in flight, per type: a pending "Too fast" must not swallow a tap on "Need an example". */
  const pending = reactive(new Set<FeedbackSignal | 'question'>())
  const sending = computed(() => [...pending])
  /** Set when the server answers `not_live`. */
  const ended = ref(false)

  function slideBody(type: FeedbackType, slideIndex?: number | null) {
    return slideIndex !== undefined && slideIndex !== null && canReferenceSlide(type) ? { slideIndex } : {}
  }

  let timer: ReturnType<typeof setInterval> | null = null
  if (import.meta.client) {
    timer = setInterval(() => {
      now.value = Date.now()
    }, 250)
    onScopeDispose(() => timer && clearInterval(timer))
  }

  const cooldowns = computed(() => Object.fromEntries(
    FEEDBACK_SIGNALS.map(s => [s, Math.max(0, Math.ceil((until[s] - now.value) / 1000))]),
  ) as Record<FeedbackSignal, number>)

  function handleError(error: unknown, type?: FeedbackSignal) {
    const data = apiErrorData(error)
    if (data.code === 'rate_limited' && type) {
      // The server still has a cooldown this page did not know about (reload, second tab/device):
      // show the countdown on the button and say why the tap was not counted.
      const seconds = data.retryAfter ?? 20
      until[type] = Date.now() + seconds * 1000
      toast.add({
        title: t('feedback.alreadySent', { type: t(`feedback.types.${type}`), seconds }),
        color: 'warning',
        icon: 'i-lucide-timer',
        duration: 4000,
      })
      return
    }
    if (data.code === 'not_live') ended.value = true
    apiError.notify(error)
  }

  /**
   * Resolves with the created event, or null if nothing was sent. `slideIndex`: an earlier slide
   * "Need an example" refers to (ignored by the server for the other signals); default the current one.
   */
  async function send(type: FeedbackSignal, slideIndex?: number | null): Promise<FeedbackCreated | null> {
    if (cooldowns.value[type] > 0 || pending.has(type)) return null
    pending.add(type)
    try {
      const res = await $fetch<FeedbackCreated>(`/api/lectures/${toValue(lectureId)}/feedback`, { method: 'POST', body: { type, ...slideBody(type, slideIndex) } })
      until[type] = Date.now() + res.cooldown * 1000
      toast.add({ title: t('feedback.sent', { type: t(`feedback.types.${type}`) }), color: 'success', icon: 'i-lucide-check', duration: 2000 })
      return res
    }
    catch (error) {
      handleError(error, type)
      return null
    }
    finally {
      pending.delete(type)
    }
  }

  /** `slideIndex`: an earlier slide the question is about; default the current one. */
  async function ask(text: string, slideIndex?: number | null) {
    pending.add('question')
    try {
      await $fetch<FeedbackCreated>(`/api/lectures/${toValue(lectureId)}/feedback`, { method: 'POST', body: { type: 'question', text, ...slideBody('question', slideIndex) } })
      toast.add({ title: t('feedback.questionSent'), color: 'success', icon: 'i-lucide-check', duration: 2000 })
      return true
    }
    catch (error) {
      handleError(error)
      return false
    }
    finally {
      pending.delete('question')
    }
  }

  return { send, ask, cooldowns, sending, ended }
}
