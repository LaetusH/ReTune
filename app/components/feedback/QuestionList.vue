<script setup lang="ts">
import type { FeedbackEvent, QuestionCategory } from '#shared/types/domain'
import type { QuestionVisibility } from '#shared/utils/questionModeration'
import type { QuestionGroupView } from '#shared/utils/questionGroups'
import { buildQuestionGroups } from '#shared/utils/questionGroups'

const props = withDefaults(defineProps<{
  questions: FeedbackEvent[]
  /** Summaries of the question groups by id (similar questions are shown as one). */
  summaries?: Record<string, string | null>
  /** Server-aligned ms: pending questions are shown after a timeout. */
  now: number
}>(), { summaries: () => ({}) })
const emit = defineEmits<{
  answer: [eventId: string]
  moderate: [eventId: string, category: QuestionCategory]
  split: [eventId: string]
}>()

const { t } = useI18n()
const showAll = ref(false)

/** Open groups first, most students first; see `buildQuestionGroups`. */
const groups = computed(() => {
  const result: Record<QuestionVisibility, QuestionGroupView[]> = { visible: [], administrative: [], pending: [], low_value: [], spam: [] }
  for (const group of buildQuestionGroups(props.questions, props.summaries, props.now)) result[group.visibility].push(group)
  return result
})

const hiddenCount = computed(() => groups.value.pending.length + groups.value.low_value.length + groups.value.spam.length)
/** Pending questions join the main list (marked) when showing all. */
const main = computed(() => (showAll.value ? [...groups.value.visible, ...groups.value.pending] : groups.value.visible))

/** Administrative questions are never hidden; low value and spam only with "show all". */
const sections = computed(() => (showAll.value ? ['administrative', 'low_value', 'spam'] as const : ['administrative'] as const)
  .map(category => ({ category, items: groups.value[category] }))
  .filter(section => section.items.length))
const hasAdministrative = computed(() => groups.value.administrative.length > 0)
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
      v-if="!main.length && !hasAdministrative"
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
      <FeedbackQuestionGroup
        v-for="group in main"
        :key="group.key"
        :group="group"
        @answer="emit('answer', $event)"
        @moderate="(id, category) => emit('moderate', id, category)"
        @split="emit('split', $event)"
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
        <FeedbackQuestionGroup
          v-for="group in section.items"
          :key="group.key"
          :group="group"
          @answer="emit('answer', $event)"
          @moderate="(id, category) => emit('moderate', id, category)"
          @split="emit('split', $event)"
        />
      </ul>
    </section>
  </div>
</template>
