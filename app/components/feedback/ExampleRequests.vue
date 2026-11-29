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

const { slideLabel } = useSlideLabels()

interface RequestGroup {
  key: string
  deckId: string | null
  slideIndex: number | null
  /** Newest first. */
  items: FeedbackEvent[]
  /** Escalation reasons of its requests (AI unavailable/failed), each once. */
  reasons: ExampleEscalationReason[]
  /** Distinct students, and those of them who asked after the AI example (the rest got none). */
  students: number
  afterAi: number
  /** Headlines (or texts) of the AI examples that did not help, each once. */
  aiExamples: string[]
  answeredAt: string | null
}

const requests = computed(() => props.examples.filter(isEscalatedExampleRequest))

/** Requests passed on for the same slide are one item: open and answered ones separately. */
function bySlide(items: FeedbackEvent[]): RequestGroup[] {
  const groups = new Map<string, RequestGroup>()
  for (const e of [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const key = exampleRequestSlideKey(e)
    const group = groups.get(key) ?? { key, deckId: e.deckId, slideIndex: e.slideIndex, items: [], reasons: [], students: 0, afterAi: 0, aiExamples: [], answeredAt: null }
    group.items.push(e)
    // Asked for after an AI example (`ready`), otherwise passed on without one.
    const aiExample = e.example?.status === 'ready' ? e.example.title || e.example.text : null
    if (aiExample && !group.aiExamples.includes(aiExample)) group.aiExamples.push(aiExample)
    const reason = e.example?.reason
    if (reason && !group.reasons.includes(reason)) group.reasons.push(reason)
    if (e.answeredAt && (!group.answeredAt || e.answeredAt > group.answeredAt)) group.answeredAt = e.answeredAt
    groups.set(key, group)
  }
  for (const group of groups.values()) {
    group.students = new Set(group.items.map(e => e.userId)).size
    group.afterAi = new Set(group.items.filter(e => e.example?.status === 'ready').map(e => e.userId)).size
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
  deckId: string | null
  slideIndex: number | null
  count: number
}

/** Students on the same slide share an example: show it once with a count, newest on top. */
const generated = computed(() => {
  const byKey = new Map<string, Generated>()
  for (const e of [...props.examples].reverse()) {
    if (e.example?.status !== 'ready' || !e.example.text || !e.example.source) continue
    const key = `${exampleRequestSlideKey(e)}:${e.example.text}`
    const item = byKey.get(key)
    if (item) item.count++
    else byKey.set(key, { key, text: e.example.text, title: e.example.title, concept: e.example.concept, source: e.example.source, deckId: e.deckId, slideIndex: e.slideIndex, count: 1 })
  }
  return [...byKey.values()]
})
</script>

<template>
  <section
    v-if="requests.length || generated.length"
    data-testid="example-requests"
  >
    <h3 class="mb-1 flex items-center gap-2 text-sm font-semibold">
      <UIcon
        :name="FEEDBACK_ICONS.need_example"
        class="text-warning"
      />
      {{ t('feedback.examples.title') }}
      <UBadge
        v-if="escalated.length"
        size="sm"
        color="warning"
        variant="subtle"
        data-testid="example-requests-open"
      >
        {{ $n(escalated.length, 'integer') }}
      </UBadge>
      <UTooltip :text="t('feedback.examples.hint')">
        <UIcon
          name="i-lucide-info"
          class="text-muted"
          :aria-label="t('feedback.examples.hint')"
        />
      </UTooltip>
    </h3>
    <template
      v-for="group in requestGroups"
      :key="group.key"
    >
      <UButton
        v-if="group.key === 'answered'"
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
        class="divide-y divide-default"
        :data-testid="group.key === 'answered' ? 'answered-requests' : undefined"
      >
        <li
          v-for="request in group.items"
          :key="request.key"
          class="flex items-center gap-2 py-1.5 text-sm"
          :class="{ 'opacity-50': request.answeredAt }"
          data-testid="example-request"
        >
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                class="inline-block font-medium first-letter:uppercase"
                data-testid="example-request-slide"
              >{{ request.slideIndex !== null ? slideLabel({ deckId: request.deckId, index: request.slideIndex }) : t('feedback.examples.noSlide') }}</span>
              <span
                class="text-muted"
                data-testid="example-request-students"
              >{{ t('feedback.examples.students', { n: request.students }, request.students) }}</span>
              <UBadge
                v-if="request.afterAi"
                size="sm"
                color="warning"
                variant="subtle"
                data-testid="example-request-after-ai"
              >
                {{ t('feedback.examples.afterAi', { n: request.afterAi }) }}
              </UBadge>
              <UBadge
                v-for="reason in request.reasons"
                :key="reason"
                size="sm"
                color="error"
                variant="subtle"
                data-testid="example-request-reason"
              >
                {{ t(`feedback.examples.reasons.${reason}`) }}
              </UBadge>
            </p>
            <p
              v-if="request.aiExamples.length"
              class="truncate text-xs text-muted"
              :title="request.aiExamples.join(' · ')"
              data-testid="example-request-ai-example"
            >
              {{ t('feedback.examples.aiExampleShown', { title: request.aiExamples.join(' · ') }) }}
            </p>
          </div>
          <span class="shrink-0 text-xs text-muted tabular-nums">{{ $d(new Date(request.items[0]!.createdAt), 'time') }}</span>
          <UTooltip
            v-if="!request.answeredAt"
            :text="t('feedback.questions.markAnswered')"
          >
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-check"
              :aria-label="t('feedback.questions.markAnswered')"
              data-testid="mark-answered"
              @click="emit('answer', request.items[0]!.id)"
            />
          </UTooltip>
          <UIcon
            v-else
            name="i-lucide-check-check"
            class="shrink-0 text-muted"
            :aria-label="t('feedback.questions.answered')"
          />
        </li>
      </ul>
    </template>

    <UButton
      v-if="generated.length"
      class="mt-1"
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
            · {{ slideLabel({ deckId: item.deckId, index: item.slideIndex }) }}
          </template>
        </p>
      </li>
    </ul>
  </section>
</template>
