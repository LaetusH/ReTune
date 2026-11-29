<script setup lang="ts">
import type { FeedbackEvent, QuestionCategory } from '#shared/types/domain'
import type { FeedbackAggregate } from '#shared/utils/feedbackAggregate'

defineProps<{
  aggregate: FeedbackAggregate
  questions: FeedbackEvent[]
  /** Summaries of the question groups by id. */
  summaries?: Record<string, string | null>
  /** "Need an example" requests with an AI example or passed on to the lecturer. */
  examples?: FeedbackEvent[]
  /** Server-aligned ms. */
  now: number
}>()
const emit = defineEmits<{
  answer: [eventId: string]
  moderate: [eventId: string, category: QuestionCategory]
  split: [eventId: string]
}>()

const { t } = useI18n()
</script>

<template>
  <section
    class="flex min-h-0 flex-col gap-6"
    :aria-label="t('feedback.panel.title')"
    data-testid="feedback-panel"
  >
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 class="flex items-center gap-2 font-semibold text-highlighted">
        <UIcon
          name="i-lucide-activity"
          class="size-4 text-primary"
        />
        {{ t('feedback.panel.title') }}
      </h2>
      <p class="flex items-center gap-1.5 text-sm text-muted">
        <UIcon
          name="i-lucide-users"
          class="size-4 shrink-0"
        />
        <span data-testid="active-students">
          <template v-if="aggregate.enrolled !== null">
            {{ t('feedback.meter.activeOfEnrolled', { active: aggregate.activeStudents, enrolled: aggregate.enrolled }) }}
          </template>
          <template v-else>
            {{ t('feedback.meter.active', { n: aggregate.activeStudents }, aggregate.activeStudents) }}
          </template>
        </span>
      </p>
    </div>
    <FeedbackMeter
      class="-mt-3"
      :aggregate="aggregate"
    />
    <FeedbackExampleRequests
      v-if="examples?.length"
      :examples="examples"
      @answer="emit('answer', $event)"
    />
    <FeedbackQuestionList
      class="min-h-0 flex-1 overflow-y-auto"
      :questions="questions"
      :summaries="summaries"
      :now="now"
      @answer="emit('answer', $event)"
      @moderate="(id, category) => emit('moderate', id, category)"
      @split="emit('split', $event)"
    />
  </section>
</template>
