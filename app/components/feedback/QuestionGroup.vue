<script setup lang="ts">
import type { QuestionCategory } from '#shared/types/domain'
import type { QuestionGroupView } from '#shared/utils/questionGroups'

const props = defineProps<{
  group: QuestionGroupView
}>()
const emit = defineEmits<{
  /** The representative question; applies to the whole group. */
  answer: [eventId: string]
  moderate: [eventId: string, category: QuestionCategory]
  /** A question that does not belong to the group. */
  split: [eventId: string]
}>()

const { t } = useI18n()
const showOriginals = ref(false)
const first = computed(() => props.group.questions[0]!)
const count = computed(() => props.group.questions.length)
const hidden = computed(() => props.group.visibility === 'low_value' || props.group.visibility === 'spam')

/** The categories the lecturer can move this group to. */
const actions = computed(() => {
  const all = [
    { category: 'useful' as const, label: t('feedback.questions.actions.useful'), name: t('feedback.questions.categories.useful') },
    { category: 'administrative' as const, label: t('feedback.questions.actions.administrative'), name: t('feedback.questions.categories.administrative') },
    { category: 'low_value' as const, label: t('feedback.questions.actions.low_value'), name: t('feedback.questions.categories.low_value') },
    { category: 'spam' as const, label: t('feedback.questions.actions.spam'), name: t('feedback.questions.categories.spam') },
  ].map(action => ({ ...action, icon: QUESTION_CATEGORY_ICONS[action.category] }))
  const current = props.group.visibility === 'visible' ? 'useful' : props.group.visibility
  return all.filter(a => a.category !== current)
})

const note = computed(() => {
  const q = first.value
  if (q.moderationSource === 'lecturer') return t('feedback.questions.movedByYou')
  // The AI's reason explains why a question was hidden; shown questions need no explanation.
  if (q.moderationSource === 'ai' && q.moderationReason && hidden.value) {
    return t('feedback.questions.aiReason', { reason: q.moderationReason })
  }
  return null
})

const { slideLabel, slidesLabel } = useSlideLabels()
const slides = computed(() => slidesLabel(props.group.slides))
</script>

<template>
  <li
    class="rounded-lg border border-default bg-default p-3 transition-colors"
    :class="{ 'opacity-60': !group.open, 'border-dashed': group.visibility === 'pending' || hidden, 'border-l-4 border-l-primary': group.open && count > 1 }"
    data-testid="question"
    :data-visibility="group.visibility"
    :data-count="count"
  >
    <p
      class="whitespace-pre-wrap break-words text-highlighted"
      :class="{ 'font-medium': count > 1 }"
    >
      {{ group.text }}
    </p>
    <div
      v-if="count > 1 || group.visibility === 'pending' || note"
      class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted"
    >
      <UBadge
        v-if="count > 1"
        color="primary"
        variant="soft"
        size="sm"
        icon="i-lucide-users"
        data-testid="question-students"
      >
        {{ group.students > 1 ? t('feedback.questions.askedBy', { n: group.students }, group.students) : t('feedback.questions.similar', { n: count }, count) }}
      </UBadge>
      <UTooltip
        v-if="group.summarised"
        :text="t('feedback.questions.summarisedHint')"
      >
        <UBadge
          color="neutral"
          variant="soft"
          size="sm"
          icon="i-lucide-sparkles"
          data-testid="question-summarised"
        >
          {{ t('feedback.questions.summarised') }}
        </UBadge>
      </UTooltip>
      <UBadge
        v-if="group.visibility === 'pending'"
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
    <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
      <span class="tabular-nums">
        {{ $d(new Date(group.firstAskedAt), 'time') }}
        <template v-if="slides">
          · {{ slides }}
        </template>
      </span>
      <div class="flex items-center gap-1">
        <UPopover :content="{ align: 'end' }">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-folder-input"
            trailing-icon="i-lucide-chevron-down"
            data-testid="moderate-menu"
          >
            {{ t('feedback.questions.move') }}
          </UButton>
          <template #content="{ close }">
            <div class="w-52 p-1">
              <p class="px-2 py-1.5 text-xs font-medium text-muted">
                {{ t('feedback.questions.moveTo') }}
              </p>
              <button
                v-for="action in actions"
                :key="action.category"
                type="button"
                class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
                :aria-label="action.label"
                :data-testid="`moderate-${action.category}`"
                @click="close(); emit('moderate', first.id, action.category)"
              >
                <UIcon
                  :name="action.icon"
                  class="size-4 shrink-0 text-muted"
                />
                {{ action.name }}
              </button>
            </div>
          </template>
        </UPopover>
        <UButton
          v-if="group.open"
          size="xs"
          variant="soft"
          icon="i-lucide-check"
          data-testid="mark-answered"
          @click="emit('answer', first.id)"
        >
          {{ t('feedback.questions.markAnswered') }}
        </UButton>
        <span
          v-else
          class="flex items-center gap-1 px-2 font-medium text-success"
        >
          <UIcon name="i-lucide-check-check" />
          {{ t('feedback.questions.answered') }}
        </span>
      </div>
    </div>
    <template v-if="count > 1">
      <UButton
        class="mt-2 -ml-2"
        size="xs"
        color="neutral"
        variant="link"
        :icon="showOriginals ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :aria-expanded="showOriginals"
        data-testid="toggle-originals"
        @click="showOriginals = !showOriginals"
      >
        {{ showOriginals ? t('feedback.questions.hideOriginals') : t('feedback.questions.showOriginals', { n: count }, count) }}
      </UButton>
      <ul
        v-if="showOriginals"
        class="mt-1 space-y-1.5 border-l-2 border-default pl-3"
        :aria-label="t('feedback.questions.originalsLabel')"
        data-testid="original-questions"
      >
        <li
          v-for="question in group.questions"
          :key="question.id"
          class="text-sm"
          data-testid="original-question"
        >
          <span class="whitespace-pre-wrap break-words">{{ question.text }}</span>
          <div class="flex items-center justify-between gap-2 text-xs text-muted">
            <span>
              {{ $d(new Date(question.createdAt), 'time') }}
              <template v-if="question.slideIndex !== null">
                · {{ slideLabel({ deckId: question.deckId, index: question.slideIndex }) }}
              </template>
            </span>
            <UButton
              v-if="group.groupId"
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-ungroup"
              :title="t('feedback.questions.splitHint')"
              data-testid="split-question"
              @click="emit('split', question.id)"
            >
              {{ t('feedback.questions.split') }}
            </UButton>
          </div>
        </li>
      </ul>
    </template>
  </li>
</template>
