<script setup lang="ts">
import type { FeedbackEvent, QuestionCategory } from '#shared/types/domain'
import type { QuestionVisibility } from '#shared/utils/questionModeration'
import { questionVisibility } from '#shared/utils/questionModeration'

const props = defineProps<{
  questions: FeedbackEvent[]
  /** Server-aligned ms: pending questions are shown after a timeout. */
  now: number
}>()
const emit = defineEmits<{
  answer: [eventId: string]
  moderate: [eventId: string, category: QuestionCategory]
}>()

const { t } = useI18n()
const showAll = ref(false)
const showAnswered = ref(false)

/** Newest on top. */
function byNewest(a: FeedbackEvent, b: FeedbackEvent) {
  return b.createdAt.localeCompare(a.createdAt)
}

interface Item {
  question: FeedbackEvent
  visibility: QuestionVisibility
}

const groups = computed(() => {
  const result: Record<QuestionVisibility, Item[]> = { visible: [], administrative: [], pending: [], low_value: [], spam: [] }
  for (const question of [...props.questions].sort(byNewest)) {
    const visibility = questionVisibility(question, props.now)
    result[visibility].push({ question, visibility })
  }
  return result
})

const hiddenCount = computed(() => groups.value.pending.length + groups.value.low_value.length + groups.value.spam.length)
const isOpen = (item: Item) => !item.question.answeredAt
/** Pending questions join the main list (marked) when showing all. */
const shownMain = computed(() => (showAll.value ? [...groups.value.visible, ...groups.value.pending] : groups.value.visible))
const main = computed(() => shownMain.value.filter(isOpen))

/** Administrative questions are never hidden; low value and spam only with "show all". */
const shownSections = computed(() => (showAll.value ? ['administrative', 'low_value', 'spam'] as const : ['administrative'] as const)
  .map(category => ({ category, items: groups.value[category] })))
const sections = computed(() => shownSections.value
  .map(section => ({ ...section, items: section.items.filter(isOpen) }))
  .filter(section => section.items.length))
const hasAdministrative = computed(() => groups.value.administrative.some(isOpen))

/** Answered questions are folded away at the bottom, newest answered on top. */
const answered = computed(() => [...shownMain.value, ...shownSections.value.flatMap(section => section.items)]
  .filter(item => item.question.answeredAt)
  .sort((a, b) => b.question.answeredAt!.localeCompare(a.question.answeredAt!)))
</script>

<template>
  <div data-testid="question-list">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3 class="flex items-center gap-2 font-semibold">
        <UIcon :name="FEEDBACK_ICONS.question" />
        {{ t('feedback.questions.title') }}
      </h3>
      <UButton
        v-if="hiddenCount || showAll"
        size="xs"
        color="neutral"
        variant="ghost"
        :icon="showAll ? 'i-lucide-eye-off' : 'i-lucide-eye'"
        :aria-pressed="showAll"
        data-testid="toggle-filtered"
        @click="showAll = !showAll"
      >
        {{ showAll ? t('feedback.questions.hideFiltered') : t('feedback.questions.showAll', { n: hiddenCount }) }}
      </UButton>
    </div>
    <p
      v-if="!main.length && !hasAdministrative && !answered.length"
      class="text-sm text-muted"
    >
      {{ t('feedback.questions.empty') }}
    </p>
    <h4
      v-if="main.length && hasAdministrative"
      class="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted"
    >
      <UIcon :name="QUESTION_CATEGORY_ICONS.useful" />
      {{ t('feedback.questions.categories.useful') }} ({{ main.length }})
    </h4>
    <ul
      v-if="main.length"
      class="space-y-2"
      data-testid="questions-on-topic"
    >
      <FeedbackQuestionItem
        v-for="item in main"
        :key="item.question.id"
        :question="item.question"
        :visibility="item.visibility"
        @answer="emit('answer', $event)"
        @moderate="(id, category) => emit('moderate', id, category)"
      />
    </ul>
    <section
      v-for="section in sections"
      :key="section.category"
      class="mt-4"
      :data-testid="`questions-${section.category}`"
    >
      <h4 class="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted">
        <UIcon :name="QUESTION_CATEGORY_ICONS[section.category]" />
        {{ t(`feedback.questions.categories.${section.category}`) }} ({{ section.items.length }})
      </h4>
      <ul class="space-y-2">
        <FeedbackQuestionItem
          v-for="item in section.items"
          :key="item.question.id"
          :question="item.question"
          :visibility="item.visibility"
          @answer="emit('answer', $event)"
          @moderate="(id, category) => emit('moderate', id, category)"
        />
      </ul>
    </section>
    <section
      v-if="answered.length"
      class="mt-4"
      data-testid="questions-answered"
    >
      <UButton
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
        v-if="showAnswered"
        class="mt-2 space-y-2"
      >
        <FeedbackQuestionItem
          v-for="item in answered"
          :key="item.question.id"
          :question="item.question"
          :visibility="item.visibility"
          @answer="emit('answer', $event)"
          @moderate="(id, category) => emit('moderate', id, category)"
        />
      </ul>
    </section>
  </div>
</template>
