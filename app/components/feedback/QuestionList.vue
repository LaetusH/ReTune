<script setup lang="ts">
import type { FeedbackEvent } from '#shared/types/domain'

const props = defineProps<{ questions: FeedbackEvent[] }>()
const emit = defineEmits<{ answer: [eventId: string] }>()

const { t } = useI18n()

/** Open questions first (oldest first), answered ones after. */
const sorted = computed(() => [...props.questions].sort((a, b) => {
  if (!a.answeredAt !== !b.answeredAt) return a.answeredAt ? 1 : -1
  return a.createdAt.localeCompare(b.createdAt)
}))
</script>

<template>
  <div data-testid="question-list">
    <h3 class="mb-2 flex items-center gap-2 font-semibold">
      <UIcon :name="FEEDBACK_ICONS.question" />
      {{ t('feedback.questions.title') }}
    </h3>
    <p
      v-if="!questions.length"
      class="text-sm text-muted"
    >
      {{ t('feedback.questions.empty') }}
    </p>
    <ul
      v-else
      class="space-y-2"
    >
      <li
        v-for="q in sorted"
        :key="q.id"
        class="rounded-lg border border-default p-3"
        :class="{ 'opacity-50': q.answeredAt }"
        data-testid="question"
      >
        <p class="whitespace-pre-wrap break-words">
          {{ q.text }}
        </p>
        <div class="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
          <span>
            {{ $d(new Date(q.createdAt), 'time') }}
            <template v-if="q.slideIndex !== null">
              · {{ t('feedback.questions.onSlide', { n: q.slideIndex + 1 }) }}
            </template>
          </span>
          <UButton
            v-if="!q.answeredAt"
            size="xs"
            variant="soft"
            icon="i-lucide-check"
            data-testid="mark-answered"
            @click="emit('answer', q.id)"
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
  </div>
</template>
