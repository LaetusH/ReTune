<script setup lang="ts">
import type { DeckInfo, LectureState } from '#shared/types/domain'

const props = defineProps<{
  courseId: string
  /** Id of the currently live lecture, if any. */
  liveLecture: string | null
  decks?: DeckInfo[]
  /** Hide the "Open presenter" button (when already in the presenter). */
  inPresenter?: boolean
}>()

const emit = defineEmits<{
  started: [lecture: LectureState]
  ended: [lecture: LectureState]
}>()

const { t } = useI18n()
const apiError = useApiError()
const title = ref('')
const NO_DECK = '__none__'
const deckId = ref<string>(NO_DECK)
const busy = ref(false)
const confirmEnd = ref(false)

// Find the projector screen ahead of time, so "Start lecture" opens the window there at once.
onMounted(primePresentationScreen)

const deckItems = computed(() => [
  { label: t('lecture.noDeck'), value: NO_DECK },
  ...(props.decks ?? []).map(d => ({ label: d.title, value: d.id })),
])

async function start() {
  busy.value = true
  // Open the presentation window now, while we still have the click gesture.
  const screen = reservePresentationScreen()
  try {
    const lecture = await $fetch<LectureState>(`/api/courses/${props.courseId}/lectures`, {
      method: 'POST',
      body: { title: title.value || undefined, deckId: deckId.value === NO_DECK ? undefined : deckId.value },
    })
    title.value = ''
    screen.navigate(lecture.id)
    emit('started', lecture)
  }
  catch (error) {
    screen.cancel()
    apiError.notify(error)
  }
  finally {
    busy.value = false
  }
}

async function end() {
  if (!props.liveLecture) return
  busy.value = true
  try {
    const lecture = await $fetch<LectureState>(`/api/lectures/${props.liveLecture}/end`, { method: 'POST' })
    confirmEnd.value = false
    emit('ended', lecture)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div data-testid="lecture-controls">
    <div
      v-if="liveLecture"
      class="flex flex-wrap items-center gap-3"
    >
      <UButton
        v-if="!inPresenter"
        :to="`/lectures/${liveLecture}/presenter`"
        icon="i-lucide-presentation"
        size="lg"
      >
        {{ t('lecture.openPresenter') }}
      </UButton>
      <UButton
        color="error"
        variant="soft"
        icon="i-lucide-square"
        :size="inPresenter ? 'md' : 'lg'"
        :loading="busy"
        @click="confirmEnd = true"
      >
        {{ t('lecture.end') }}
      </UButton>
    </div>

    <form
      v-else
      class="flex flex-col gap-3"
      @submit.prevent="start"
    >
      <UFormField :label="t('lecture.titleLabel')">
        <UInput
          v-model="title"
          :placeholder="t('lecture.titlePlaceholder')"
          maxlength="160"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-if="decks?.length"
        :label="t('lecture.deckLabel')"
      >
        <USelect
          v-model="deckId"
          :items="deckItems"
          class="w-full"
        />
      </UFormField>
      <div class="pt-1">
        <UButton
          type="submit"
          icon="i-lucide-play"
          size="lg"
          :loading="busy"
        >
          {{ t('lecture.start') }}
        </UButton>
      </div>
    </form>

    <UModal
      v-model:open="confirmEnd"
      :title="t('lecture.endConfirmTitle')"
      :description="t('lecture.endConfirmText')"
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="confirmEnd = false"
          >
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            color="error"
            :loading="busy"
            data-testid="confirm-end-lecture"
            @click="end"
          >
            {{ t('lecture.end') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
