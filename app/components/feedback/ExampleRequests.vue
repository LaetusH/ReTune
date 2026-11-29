<script setup lang="ts">
import type { ExampleEscalationReason, ExampleSource, FeedbackEvent } from '#shared/types/domain'

/**
 * Lecturer: "Need an example" requests that were passed on (no trustworthy example found), one item
 * per slide with the number of students, and the AI examples students were shown.
 */
const props = defineProps<{ examples: FeedbackEvent[] }>()
const emit = defineEmits<{ answer: [eventId: string] }>()
const { t } = useI18n()
const showGenerated = ref(false)
const showAnswered = ref(false)

interface RequestGroup {
  key: string
  slideIndex: number | null
  /** Newest first. */
  items: FeedbackEvent[]
  /** Escalation reasons of its requests (AI unavailable/failed), each once. */
  reasons: ExampleEscalationReason[]
  answeredAt: string | null
}

const requests = computed(() => props.examples.filter(isEscalatedExampleRequest))

/** Requests passed on for the same slide are one item: open and answered ones separately. */
function bySlide(items: FeedbackEvent[]): RequestGroup[] {
  const groups = new Map<string, RequestGroup>()
  for (const e of [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const key = exampleRequestSlideKey(e)
    const group = groups.get(key) ?? { key, slideIndex: e.slideIndex, items: [], reasons: [], answeredAt: null }
    group.items.push(e)
    const reason = e.example?.reason
    if (reason && !group.reasons.includes(reason)) group.reasons.push(reason)
    if (e.answeredAt && (!group.answeredAt || e.answeredAt > group.answeredAt)) group.answeredAt = e.answeredAt
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** Open requests, slide with the newest request on top. */
const escalated = computed(() => bySlide(requests.value.filter(e => !e.answeredAt)))
/** Answered requests are folded away, newest answered on top. */
const answered = computed(() => bySlide(requests.value.filter(e => e.answeredAt))
  .sort((a, b) => b.answeredAt!.localeCompare(a.answeredAt!)))
const requestGroups = computed(() => [
  { key: 'open', items: escalated.value },
  ...(answered.value.length ? [{ key: 'answered', items: showAnswered.value ? answered.value : [] }] : []),
])

interface Generated {
  key: string
  text: string
  title: string | null
  concept: string | null
  source: ExampleSource
  slideIndex: number | null
  count: number
}

/** Students on the same slide share an example: show it once with a count, newest on top. */
const generated = computed(() => {
  const byKey = new Map<string, Generated>()
  for (const e of [...props.examples].reverse()) {
    if (e.example?.status !== 'ready' || !e.example.text || !e.example.source) continue
    const key = `${e.slideIndex}:${e.example.text}`
    const item = byKey.get(key)
    if (item) item.count++
    else byKey.set(key, { key, text: e.example.text, title: e.example.title, concept: e.example.concept, source: e.example.source, slideIndex: e.slideIndex, count: 1 })
  }
  return [...byKey.values()]
})
</script>

<template>
  <section
    v-if="requests.length || generated.length"
    data-testid="example-requests"
  >
    <h3 class="mb-2 flex items-center gap-2 font-semibold">
      <UIcon :name="FEEDBACK_ICONS.need_example" />
      {{ t('feedback.examples.title') }}
    </h3>
    <template
      v-for="group in requestGroups"
      :key="group.key"
    >
      <UButton
        v-if="group.key === 'answered'"
        class="mt-2"
        size="xs"
        color="neutral"
        variant="ghost"
        :icon="showAnswered ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :aria-expanded="showAnswered"
        data-testid="toggle-answered"
        @click="showAnswered = !showAnswered"
      >
        {{ t('feedback.questions.answeredCount', { n: answered.length }) }}
      </UButton>
      <ul
        v-if="group.items.length"
        class="space-y-2"
        :class="{ 'mt-2': group.key === 'answered' }"
        :data-testid="group.key === 'answered' ? 'answered-requests' : undefined"
      >
        <li
          v-for="request in group.items"
          :key="request.key"
          class="rounded-lg border border-default p-3"
          :class="{ 'opacity-50': request.answeredAt }"
          data-testid="example-request"
        >
          <p>{{ t('feedback.examples.requested', { n: request.items.length }, request.items.length) }}</p>
          <p
            v-for="reason in request.reasons"
            :key="reason"
            class="mt-1 text-xs text-error"
            data-testid="example-request-reason"
          >
            {{ t(`feedback.examples.reasons.${reason}`) }}
          </p>
          <div class="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
            <span>
              {{ $d(new Date(request.items[0]!.createdAt), 'time') }}
              <template v-if="request.slideIndex !== null">
                · {{ t('feedback.questions.onSlide', { n: request.slideIndex + 1 }) }}
              </template>
            </span>
            <UButton
              v-if="!request.answeredAt"
              size="xs"
              variant="soft"
              icon="i-lucide-check"
              data-testid="mark-answered"
              @click="emit('answer', request.items[0]!.id)"
            >
              {{ t('feedback.questions.markAnswered') }}
            </UButton>
            <span
              v-else
              class="flex items-center gap-1"
            >
              <UIcon name="i-lucide-check-check" />
              {{ t('feedback.questions.answered') }}
            </span>
          </div>
        </li>
      </ul>
    </template>

    <UButton
      v-if="generated.length"
      class="mt-2"
      size="xs"
      color="neutral"
      variant="ghost"
      :icon="showGenerated ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      :aria-expanded="showGenerated"
      data-testid="toggle-generated"
      @click="showGenerated = !showGenerated"
    >
      {{ t('feedback.examples.generated', { n: generated.length }) }}
    </UButton>
    <ul
      v-if="showGenerated"
      class="mt-2 space-y-2"
      data-testid="generated-examples"
    >
      <li
        v-for="item in generated"
        :key="item.key"
        class="rounded-lg border border-dashed border-default p-3"
        data-testid="generated-example"
      >
        <p
          v-if="item.title"
          class="break-words text-sm font-semibold"
        >
          {{ item.title }}
        </p>
        <p
          v-if="item.concept"
          class="text-xs text-muted"
        >
          {{ t('feedback.example.concept', { concept: item.concept }) }}
        </p>
        <p class="whitespace-pre-wrap break-words text-sm">
          {{ item.text }}
        </p>
        <FeedbackExampleSource
          class="mt-1 text-muted"
          :source="item.source"
        />
        <p class="mt-1 text-xs text-muted">
          {{ t('feedback.examples.shown', { n: item.count }, item.count) }}
          <template v-if="item.slideIndex !== null">
            · {{ t('feedback.questions.onSlide', { n: item.slideIndex + 1 }) }}
          </template>
        </p>
      </li>
    </ul>
  </section>
</template>
