import type { FeedbackEvent, FeedbackList, QuestionCategory } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'
import { aggregate as aggregateFeedback, FEEDBACK_WINDOW_MS } from '#shared/utils/feedbackAggregate'

/**
 * Lecturer side: loads all feedback of a lecture, applies live pushes, re-syncs
 * after reconnects (`?since=`), and recomputes the aggregate every few seconds.
 */
export function useLectureFeedback(lectureId: MaybeRefOrGetter<string>) {
  const id = computed(() => toValue(lectureId))
  const events = ref<FeedbackEvent[]>([])
  const enrolled = ref<number | null>(null)
  const loaded = ref(false)
  const realtime = useRealtime()
  const apiError = useApiError()
  const { now } = useServerClock()

  function upsert(incoming: FeedbackEvent[]) {
    const byId = new Map(events.value.map(e => [e.id, e]))
    for (const e of incoming) byId.set(e.id, { ...byId.get(e.id), ...e })
    events.value = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  async function load(since?: string) {
    try {
      const res = await $fetch<FeedbackList>(`/api/lectures/${id.value}/feedback`, { query: since ? { since } : {} })
      upsert(res.events)
      enrolled.value = res.enrolled
      loaded.value = true
    }
    catch (error) {
      apiError.notify(error)
    }
  }

  async function markAnswered(eventId: string) {
    const event = events.value.find(e => e.id === eventId)
    if (!event || event.answeredAt) return
    const previous = event.answeredAt
    event.answeredAt = new Date(now.value).toISOString()
    try {
      const updated = await $fetch<FeedbackEvent>(`/api/lectures/${id.value}/questions/${eventId}`, {
        method: 'PATCH',
        body: { answered: true },
      })
      upsert([updated])
    }
    catch (error) {
      event.answeredAt = previous
      apiError.notify(error)
    }
  }

  /** Lecturer override of the AI moderation (optimistic). */
  async function setModeration(eventId: string, moderation: QuestionCategory) {
    const event = events.value.find(e => e.id === eventId)
    if (!event || event.type !== 'question') return
    const previous = { moderation: event.moderation, moderationReason: event.moderationReason, moderationSource: event.moderationSource }
    Object.assign(event, { moderation, moderationReason: null, moderationSource: 'lecturer' })
    try {
      const updated = await $fetch<FeedbackEvent>(`/api/lectures/${id.value}/questions/${eventId}`, {
        method: 'PATCH',
        body: { moderation },
      })
      upsert([updated])
    }
    catch (error) {
      Object.assign(event, previous)
      apiError.notify(error)
    }
  }

  if (import.meta.client) {
    let resync: ReturnType<typeof setTimeout> | null = null
    realtime.subscribe(topics.lectureFeedback(id.value), (message) => {
      if (message.type === 'feedback.created') {
        const isNewStudent = !events.value.some(e => e.userId === message.event.userId)
        upsert([message.event])
        // Students may have joined since the initial load: refresh the enrolled count.
        if (isNewStudent && !resync) {
          resync = setTimeout(() => {
            resync = null
            load(message.event.createdAt)
          }, 1000)
        }
      }
      if (message.type === 'question.answered') {
        const event = events.value.find(e => e.id === message.eventId)
        if (event) event.answeredAt = message.answeredAt
      }
      if (message.type === 'example.updated') {
        const event = events.value.find(e => e.id === message.eventId)
        if (event) event.example = message.example
      }
      if (message.type === 'question.moderated') {
        const event = events.value.find(e => e.id === message.eventId)
        if (event) {
          Object.assign(event, {
            moderation: message.moderation,
            moderationReason: message.moderationReason,
            moderationSource: message.moderationSource,
          })
        }
      }
    })
    realtime.onReconnect(() => {
      // Re-fetch everything since the window start plus all questions' states.
      load()
    })
    onMounted(() => load())
  }

  /** Recomputed on every push and on each server-clock tick (1 s). */
  const aggregate = computed(() => aggregateFeedback(events.value, now.value, FEEDBACK_WINDOW_MS, enrolled.value))
  const questions = computed(() => events.value.filter(e => e.type === 'question'))
  /** "Need an example" requests that got an AI example or were passed on to the lecturer. */
  const examples = computed(() => events.value.filter(e => e.type === 'need_example' && e.example && e.example.status !== 'pending'))

  return { events, enrolled, loaded, aggregate, questions, examples, now, markAnswered, setModeration, reload: () => load() }
}
