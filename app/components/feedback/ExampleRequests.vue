<script setup lang="ts">
import type { ExampleSource, FeedbackEvent } from '#shared/types/domain'

/**
 * Lecturer: "Need an example" requests that were passed on (no trustworthy example found) and the
 * AI examples students were shown.
 */
const props = defineProps<{ examples: FeedbackEvent[] }>()
const emit = defineEmits<{ answer: [eventId: string] }>()
const { t } = useI18n()
const showGenerated = ref(false)

/** Open requests first (oldest first), answered ones after. */
const escalated = computed(() => props.examples
  .filter(e => e.example?.status === 'escalated')
  .sort((a, b) => (!a.answeredAt !== !b.answeredAt ? (a.answeredAt ? 1 : -1) : a.createdAt.localeCompare(b.createdAt))))

interface Generated {
  key: string
  text: string
  title: string | null
  concept: string | null
  source: ExampleSource
  slideIndex: number | null
  count: number
}

/** Students on the same slide share an example: show it once with a count. */
const generated = computed(() => {
  const byKey = new Map<string, Generated>()
  for (const e of props.examples) {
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
    v-if="escalated.length || generated.length"
    data-testid="example-requests"
  >
    <h3 class="mb-2 flex items-center gap-2 font-semibold">
      <UIcon :name="FEEDBACK_ICONS.need_example" />
      {{ t('feedback.examples.title') }}
    </h3>
    <ul
      v-if="escalated.length"
      class="space-y-2"
    >
      <li
        v-for="request in escalated"
        :key="request.id"
        class="rounded-lg border border-default p-3"
        :class="{ 'opacity-50': request.answeredAt }"
        data-testid="example-request"
      >
        <p>{{ t('feedback.examples.requested') }}</p>
        <p
          v-if="request.example?.reason"
          class="mt-1 text-xs text-error"
          data-testid="example-request-reason"
        >
          {{ t(`feedback.examples.reasons.${request.example.reason}`) }}
        </p>
        <div class="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
          <span>
            {{ $d(new Date(request.createdAt), 'time') }}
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
            @click="emit('answer', request.id)"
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
