import type { FeedbackCreated, FeedbackSignal } from '#shared/types/domain'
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
  const sending = ref<FeedbackSignal | 'question' | null>(null)
  /** Set when the server answers `not_live`. */
  const ended = ref(false)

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
      until[type] = Date.now() + (data.retryAfter ?? 20) * 1000
      return
    }
    if (data.code === 'not_live') ended.value = true
    apiError.notify(error)
  }

  async function send(type: FeedbackSignal) {
    if (cooldowns.value[type] > 0 || sending.value) return false
    sending.value = type
    try {
      const res = await $fetch<FeedbackCreated>(`/api/lectures/${toValue(lectureId)}/feedback`, { method: 'POST', body: { type } })
      until[type] = Date.now() + res.cooldown * 1000
      toast.add({ title: t('feedback.sent', { type: t(`feedback.types.${type}`) }), color: 'success', icon: 'i-lucide-check', duration: 2000 })
      return true
    }
    catch (error) {
      handleError(error, type)
      return false
    }
    finally {
      sending.value = null
    }
  }

  async function ask(text: string) {
    sending.value = 'question'
    try {
      await $fetch<FeedbackCreated>(`/api/lectures/${toValue(lectureId)}/feedback`, { method: 'POST', body: { type: 'question', text } })
      toast.add({ title: t('feedback.questionSent'), color: 'success', icon: 'i-lucide-check', duration: 2000 })
      return true
    }
    catch (error) {
      handleError(error)
      return false
    }
    finally {
      sending.value = null
    }
  }

  return { send, ask, cooldowns, sending, ended }
}
