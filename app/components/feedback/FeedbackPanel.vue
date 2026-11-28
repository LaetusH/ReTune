<script setup lang="ts">
import type { FeedbackEvent, QuestionCategory } from '#shared/types/domain'
import type { FeedbackAggregate } from '#shared/utils/feedbackAggregate'

defineProps<{
  aggregate: FeedbackAggregate
  questions: FeedbackEvent[]
  /** Server-aligned ms. */
  now: number
}>()
const emit = defineEmits<{
  answer: [eventId: string]
  moderate: [eventId: string, category: QuestionCategory]
}>()

const { t } = useI18n()
</script>

<template>
  <section
    class="flex min-h-0 flex-col gap-6"
    :aria-label="t('feedback.panel.title')"
    data-testid="feedback-panel"
  >
    <FeedbackMeter :aggregate="aggregate" />
    <FeedbackQuestionList
      class="min-h-0 flex-1 overflow-y-auto"
      :questions="questions"
      :now="now"
      @answer="emit('answer', $event)"
      @moderate="(id, category) => emit('moderate', id, category)"
    />
  </section>
</template>
