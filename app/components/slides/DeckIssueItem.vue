<script setup lang="ts">
import type { DeckIssue, IgnoreScope } from '#shared/types/domain'

const props = withDefaults(defineProps<{
  issue: DeckIssue
  busy?: boolean
  /** The "Slide n" button that opens the preview. */
  slideButton?: boolean
}>(), { busy: false, slideButton: true })
const emit = defineEmits<{
  show: []
  ignore: [scope: IgnoreScope]
  restore: []
}>()

const { t } = useI18n()
const toast = useToast()
/** Typos are the prominent kind; content notes are shown quieter. */
const prominent = computed(() => props.issue.kind === 'typo')

async function copy() {
  if (!props.issue.suggestion) return
  await navigator.clipboard.writeText(props.issue.suggestion)
  toast.add({ title: t('slides.proofread.copied'), color: 'success', icon: 'i-lucide-check' })
}
</script>

<template>
  <li
    class="flex items-start gap-3 py-2"
    :class="{ 'opacity-60': issue.ignored }"
    data-testid="deck-issue"
    :data-kind="issue.kind"
    :data-ignored="issue.ignored"
  >
    <UTooltip
      v-if="slideButton"
      :text="t('slides.proofread.showSlide', { n: issue.slideIndex + 1 })"
    >
      <UButton
        size="xs"
        :color="prominent ? 'warning' : 'neutral'"
        variant="soft"
        class="min-w-16 shrink-0 justify-center"
        :aria-label="t('slides.proofread.showSlide', { n: issue.slideIndex + 1 })"
        data-testid="deck-issue-show"
        @click="emit('show')"
      >
        {{ t('slides.proofread.slide', { n: issue.slideIndex + 1 }) }}
      </UButton>
    </UTooltip>
    <div
      class="min-w-0 flex-1 space-y-0.5"
      :class="prominent ? 'text-sm' : 'text-xs text-muted'"
    >
      <!-- leading-6: the first line is as tall as the xs buttons beside it, so they line up. -->
      <p class="break-words leading-6">
        <del
          class="decoration-2"
          :class="prominent ? 'text-error decoration-error/60' : 'decoration-muted'"
        >{{ issue.excerpt }}</del>
        <span class="mx-1 inline-flex h-[1lh] items-center align-top">
          <UIcon
            name="i-lucide-arrow-right"
            class="size-3.5 text-muted"
          />
        </span>
        <ins
          v-if="issue.suggestion"
          class="font-medium no-underline"
          :class="prominent ? 'text-success' : 'text-default'"
          data-testid="deck-issue-suggestion"
        >{{ issue.suggestion }}</ins>
        <span
          v-else
          class="italic text-muted"
        >{{ t('slides.proofread.noSuggestion') }}</span>
      </p>
      <p
        v-if="issue.explanation"
        class="text-xs text-muted"
      >
        {{ issue.explanation }}
      </p>
      <UBadge
        v-if="issue.ignoredInCourse"
        size="sm"
        color="neutral"
        variant="soft"
        icon="i-lucide-book-x"
      >
        {{ t('slides.proofread.ignoredInCourse') }}
      </UBadge>
    </div>
    <div class="flex shrink-0 items-center">
      <template v-if="!issue.ignored">
        <UTooltip
          v-if="issue.suggestion"
          :text="t('slides.proofread.copy')"
        >
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-copy"
            :aria-label="t('slides.proofread.copy')"
            @click="copy"
          />
        </UTooltip>
        <UTooltip :text="t('slides.proofread.ignoreDeck')">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-eye-off"
            :loading="busy"
            :aria-label="t('slides.proofread.ignoreDeck')"
            data-testid="deck-issue-ignore"
            @click="emit('ignore', 'deck')"
          />
        </UTooltip>
        <UTooltip :text="t('slides.proofread.ignoreCourse', { term: issue.excerpt })">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-book-x"
            :disabled="busy"
            :aria-label="t('slides.proofread.ignoreCourse', { term: issue.excerpt })"
            data-testid="deck-issue-ignore-course"
            @click="emit('ignore', 'course')"
          />
        </UTooltip>
      </template>
      <UTooltip
        v-else
        :text="issue.ignoredInCourse ? t('slides.proofread.restoreCourse', { term: issue.excerpt }) : t('slides.proofread.restoreDeck')"
      >
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-undo-2"
          :loading="busy"
          :aria-label="issue.ignoredInCourse ? t('slides.proofread.restoreCourse', { term: issue.excerpt }) : t('slides.proofread.restoreDeck')"
          data-testid="deck-issue-restore"
          @click="emit('restore')"
        />
      </UTooltip>
    </div>
  </li>
</template>
