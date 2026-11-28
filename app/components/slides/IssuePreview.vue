<script setup lang="ts">
import type { DeckInfo, DeckIssue, IgnoreScope } from '#shared/types/domain'

const props = defineProps<{
  deck: DeckInfo
  /** The issues to page through (the one at `index` is shown). */
  issues: DeckIssue[]
}>()
/** Index into `issues`; null closes the preview. */
const index = defineModel<number | null>('index', { required: true })
const emit = defineEmits<{
  ignore: [issue: DeckIssue, scope: IgnoreScope]
  restore: [issue: DeckIssue]
}>()

const { t } = useI18n()
const issue = computed(() => (index.value === null ? null : props.issues[index.value] ?? null))
const open = computed({
  get: () => issue.value !== null,
  set: (value) => {
    if (!value) index.value = null
  },
})
// Only load the PDF once a preview is opened.
const { doc } = usePdfDocument(() => (issue.value ? deckFileUrl(props.deck) : null))

function step(delta: number) {
  if (index.value === null) return
  const next = index.value + delta
  if (next >= 0 && next < props.issues.length) index.value = next
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="issue ? t('slides.proofread.preview', { n: issue.slideIndex + 1, total: deck.pageCount }) : ''"
    :description="deck.title"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <div
        v-if="issue"
        class="space-y-4"
        data-testid="issue-preview"
      >
        <div class="aspect-video w-full rounded-md bg-muted">
          <SlidesPdfSlide
            :doc="doc"
            :page-index="issue.slideIndex"
            :highlight="issue.excerpt"
          />
        </div>
        <ul>
          <SlidesDeckIssueItem
            :issue="issue"
            class="!py-0"
            :slide-button="false"
            @ignore="emit('ignore', issue, $event)"
            @restore="emit('restore', issue)"
          />
        </ul>
      </div>
    </template>
    <template
      v-if="issues.length > 1"
      #footer
    >
      <div class="flex w-full gap-2">
        <UButton
          v-if="index"
          color="neutral"
          variant="soft"
          icon="i-lucide-chevron-left"
          data-testid="issue-preview-prev"
          @click="step(-1)"
        >
          {{ t('slides.proofread.prevIssue') }}
        </UButton>
        <UButton
          v-if="index !== null && index < issues.length - 1"
          color="neutral"
          variant="soft"
          class="ml-auto"
          trailing-icon="i-lucide-chevron-right"
          data-testid="issue-preview-next"
          @click="step(1)"
        >
          {{ t('slides.proofread.nextIssue') }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
