<script setup lang="ts">
import type { FeedbackEvent, QuestionCategory } from '#shared/types/domain'
import type { QuestionVisibility } from '#shared/utils/questionModeration'

const props = defineProps<{
  question: FeedbackEvent
  visibility: QuestionVisibility
}>()
const emit = defineEmits<{
  answer: [eventId: string]
  moderate: [eventId: string, category: QuestionCategory]
}>()

const { t } = useI18n()

/** The categories the lecturer can move this question to. */
const actions = computed(() => {
  const all = [
    { category: 'useful' as const, icon: 'i-lucide-eye', label: t('feedback.questions.actions.useful') },
    { category: 'administrative' as const, icon: 'i-lucide-clipboard-list', label: t('feedback.questions.actions.administrative') },
    { category: 'low_value' as const, icon: 'i-lucide-arrow-down-to-line', label: t('feedback.questions.actions.low_value') },
    { category: 'spam' as const, icon: 'i-lucide-ban', label: t('feedback.questions.actions.spam') },
  ]
  const current = props.visibility === 'visible' ? 'useful' : props.visibility
  return all.filter(a => a.category !== current)
})

const note = computed(() => {
  const q = props.question
  if (q.moderationSource === 'lecturer') return t('feedback.questions.movedByYou')
  // The AI's reason explains why a question was hidden; shown questions need no explanation.
  const hidden = props.visibility === 'low_value' || props.visibility === 'spam'
  if (q.moderationSource === 'ai' && q.moderationReason && hidden) {
    return t('feedback.questions.aiReason', { reason: q.moderationReason })
  }
  return null
})
</script>

<template>
  <li
    class="rounded-lg border border-default p-3"
    :class="{ 'opacity-50': question.answeredAt, 'border-dashed': visibility === 'pending' || visibility === 'low_value' || visibility === 'spam' }"
    data-testid="question"
    :data-visibility="visibility"
  >
    <p class="whitespace-pre-wrap break-words">
      {{ question.text }}
    </p>
    <div
      v-if="visibility === 'pending' || note"
      class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted"
    >
      <UBadge
        v-if="visibility === 'pending'"
        color="neutral"
        variant="soft"
        size="sm"
        icon="i-lucide-loader-circle"
      >
        {{ t('feedback.questions.checking') }}
      </UBadge>
      <span
        v-if="note"
        data-testid="moderation-note"
      >{{ note }}</span>
    </div>
    <div class="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
      <span>
        {{ $d(new Date(question.createdAt), 'time') }}
        <template v-if="question.slideIndex !== null">
          · {{ t('feedback.questions.onSlide', { n: question.slideIndex + 1 }) }}
        </template>
      </span>
      <div class="flex items-center gap-1">
        <UButton
          v-for="action in actions"
          :key="action.category"
          size="xs"
          color="neutral"
          variant="ghost"
          :icon="action.icon"
          :aria-label="action.label"
          :title="action.label"
          :data-testid="`moderate-${action.category}`"
          @click="emit('moderate', question.id, action.category)"
        />
        <UButton
          v-if="!question.answeredAt"
          size="xs"
          variant="soft"
          icon="i-lucide-check"
          data-testid="mark-answered"
          @click="emit('answer', question.id)"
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
    </div>
  </li>
</template>
