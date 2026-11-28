<script setup lang="ts">
import type { DeckInfo, DeckIssue, IgnoreScope } from '#shared/types/domain'

const props = defineProps<{ deck: DeckInfo }>()
const emit = defineEmits<{ updated: [deck: DeckInfo] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const proofread = computed(() => props.deck.proofread)
const hasIssues = computed(() => proofread.value.typos + proofread.value.contentNotes > 0)
const expanded = ref(false)
const showIgnored = ref(false)
const issues = ref<DeckIssue[] | null>(null)
const loading = ref(false)
const checking = ref(false)
const busy = ref<string | null>(null)
/** Index into `previewList` of the issue shown in the slide preview. */
const previewIndex = ref<number | null>(null)

const open = computed(() => (issues.value ?? []).filter(i => !i.ignored))
const typos = computed(() => open.value.filter(i => i.kind === 'typo'))
const contentNotes = computed(() => open.value.filter(i => i.kind === 'content'))
const ignored = computed(() => (issues.value ?? []).filter(i => i.ignored))
/** The preview pages through the issues in the order they are listed. */
const previewList = computed(() => [...typos.value, ...contentNotes.value, ...(showIgnored.value ? ignored.value : [])])

async function load() {
  loading.value = true
  try {
    issues.value = await $fetch<DeckIssue[]>(`/api/decks/${props.deck.id}/issues`)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    loading.value = false
  }
}

function toggle() {
  expanded.value = !expanded.value
  if (expanded.value) load()
}

// A finished re-check or a new file brings new issues.
watch(() => [proofread.value.status, props.deck.revision] as const, ([status]) => {
  previewIndex.value = null
  if (status !== 'ready') {
    expanded.value = false
    issues.value = null
  }
  else if (expanded.value) {
    load()
  }
})
// Course-wide ignored terms changed elsewhere (another deck, the term list): counts are pushed.
watch(() => [proofread.value.typos, proofread.value.contentNotes] as const, () => {
  if (expanded.value && proofread.value.status === 'ready' && !busy.value) load()
})

async function setIgnored(issue: DeckIssue, value: boolean, scope: IgnoreScope = 'deck') {
  busy.value = issue.id
  try {
    const result = await $fetch<{ issue: DeckIssue, deck: DeckInfo }>(`/api/decks/${props.deck.id}/issues/${issue.id}`, {
      method: 'PATCH',
      body: { ignored: value, scope },
    })
    // Keep the preview on the same issue while the lists regroup, or move on if it was hidden.
    const position = previewIndex.value
    const shown = position === null ? null : previewList.value[position]?.id
    // A course-wide change can affect other issues with the same text too.
    if (scope === 'course' || issue.ignoredInCourse) await load()
    else issues.value = (issues.value ?? []).map(i => (i.id === issue.id ? result.issue : i))
    if (position !== null) {
      const index = previewList.value.findIndex(i => i.id === shown)
      const fallback = Math.min(position, previewList.value.length - 1)
      previewIndex.value = index >= 0 ? index : fallback >= 0 ? fallback : null
    }
    emit('updated', result.deck)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    busy.value = null
  }
}

async function check() {
  checking.value = true
  try {
    const updated = await $fetch<DeckInfo>(`/api/decks/${props.deck.id}/proofread`, { method: 'POST' })
    if (updated.proofread.status === 'disabled') {
      toast.add({ title: t('slides.proofread.status.disabled'), color: 'warning', icon: 'i-lucide-spell-check' })
    }
    emit('updated', updated)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    checking.value = false
  }
}

function show(issue: DeckIssue) {
  const index = previewList.value.findIndex(i => i.id === issue.id)
  previewIndex.value = index >= 0 ? index : null
}
</script>

<template>
  <div
    class="space-y-2 text-sm"
    data-testid="deck-proofread"
    :data-status="proofread.status"
  >
    <div class="flex flex-wrap items-center gap-2">
      <template v-if="proofread.status === 'pending'">
        <UIcon
          name="i-lucide-loader-circle"
          class="size-4 animate-spin text-muted"
        />
        <span
          class="text-muted"
          role="status"
        >{{ t('slides.proofread.status.pending') }}</span>
      </template>

      <template v-else-if="proofread.status === 'ready'">
        <UButton
          v-if="proofread.typos"
          size="xs"
          color="warning"
          variant="soft"
          icon="i-lucide-spell-check"
          :trailing-icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
          :aria-expanded="expanded"
          data-testid="deck-proofread-toggle"
          @click="toggle"
        >
          {{ t('slides.proofread.typos', { n: proofread.typos }, proofread.typos) }}
        </UButton>
        <template v-else>
          <UIcon
            name="i-lucide-circle-check"
            class="size-4 text-success"
          />
          <span class="text-muted">{{ t('slides.proofread.status.ready') }}</span>
        </template>
        <UButton
          v-if="proofread.contentNotes"
          size="xs"
          color="neutral"
          variant="link"
          class="px-0"
          :aria-expanded="expanded"
          data-testid="deck-proofread-content"
          @click="toggle"
        >
          {{ t('slides.proofread.contentNotes', { n: proofread.contentNotes }, proofread.contentNotes) }}
        </UButton>
        <UButton
          v-if="!hasIssues && !proofread.current"
          size="xs"
          color="neutral"
          variant="link"
          class="px-0"
          :loading="checking"
          data-testid="deck-proofread-check"
          @click="check"
        >
          {{ t('slides.proofread.recheck') }}
        </UButton>
      </template>

      <template v-else>
        <span class="text-muted">{{ t(`slides.proofread.status.${proofread.status}`) }}</span>
        <UButton
          v-if="proofread.status !== 'no_text'"
          size="xs"
          variant="soft"
          icon="i-lucide-spell-check"
          :loading="checking"
          data-testid="deck-proofread-check"
          @click="check"
        >
          {{ proofread.status === 'failed' ? t('slides.proofread.retry') : t('slides.proofread.check') }}
        </UButton>
      </template>
    </div>

    <div
      v-if="expanded"
      class="space-y-3 rounded-md border border-default p-3"
      data-testid="deck-issues"
    >
      <p
        v-if="loading && !issues"
        class="text-muted"
      >
        {{ t('common.loading') }}
      </p>
      <template v-else-if="issues">
        <section v-if="typos.length">
          <h4 class="text-xs font-semibold tracking-wide text-muted uppercase">
            {{ t('slides.proofread.typosHeading') }}
          </h4>
          <ul class="divide-y divide-default">
            <SlidesDeckIssueItem
              v-for="issue in typos"
              :key="issue.id"
              :issue="issue"
              :busy="busy === issue.id"
              @show="show(issue)"
              @ignore="setIgnored(issue, true, $event)"
            />
          </ul>
        </section>

        <section
          v-if="contentNotes.length"
          data-testid="deck-content-notes"
        >
          <h4 class="text-xs font-medium text-muted">
            {{ t('slides.proofread.contentHeading') }}
            <span class="font-normal">· {{ t('slides.proofread.contentHint') }}</span>
          </h4>
          <ul class="divide-y divide-default">
            <SlidesDeckIssueItem
              v-for="issue in contentNotes"
              :key="issue.id"
              :issue="issue"
              :busy="busy === issue.id"
              @show="show(issue)"
              @ignore="setIgnored(issue, true, $event)"
            />
          </ul>
        </section>

        <p
          v-if="!open.length"
          class="text-muted"
        >
          {{ t('slides.proofread.allIgnored') }}
        </p>

        <section v-if="ignored.length">
          <UButton
            size="xs"
            color="neutral"
            variant="link"
            class="px-0"
            data-testid="deck-show-ignored"
            @click="showIgnored = !showIgnored"
          >
            {{ showIgnored ? t('slides.proofread.hideIgnored') : t('slides.proofread.showIgnored', { n: ignored.length }) }}
          </UButton>
          <ul
            v-if="showIgnored"
            class="divide-y divide-default"
          >
            <SlidesDeckIssueItem
              v-for="issue in ignored"
              :key="issue.id"
              :issue="issue"
              :busy="busy === issue.id"
              @show="show(issue)"
              @restore="setIgnored(issue, false)"
            />
          </ul>
        </section>

        <div class="space-y-2 border-t border-default pt-3">
          <p class="text-xs text-muted">
            {{ deck.used ? t('slides.proofread.usedHint') : t('slides.proofread.fixHint') }}
          </p>
          <div class="flex flex-wrap items-center gap-2">
            <SlidesDeckReplace
              v-if="!deck.used"
              :deck="deck"
              @replaced="emit('updated', $event)"
            />
            <!-- Only for a file that was not checked: the same file would give the same result. -->
            <UButton
              v-if="!proofread.current"
              size="sm"
              color="neutral"
              variant="ghost"
              icon="i-lucide-refresh-cw"
              :loading="checking"
              data-testid="deck-proofread-check"
              @click="check"
            >
              {{ t('slides.proofread.recheck') }}
            </UButton>
          </div>
        </div>
      </template>
    </div>

    <SlidesIssuePreview
      v-model:index="previewIndex"
      :deck="deck"
      :issues="previewList"
      @ignore="(issue, scope) => setIgnored(issue, true, scope)"
      @restore="setIgnored($event, false)"
    />
  </div>
</template>
