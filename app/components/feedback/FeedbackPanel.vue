<script setup lang="ts">
import type { FeedbackEvent } from '#shared/types/domain'
import type { FeedbackAggregate } from '#shared/utils/feedbackAggregate'

defineProps<{
  aggregate: FeedbackAggregate
  questions: FeedbackEvent[]
}>()
const emit = defineEmits<{ answer: [eventId: string] }>()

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
      @answer="emit('answer', $event)"
    />
  </section>
</template>
