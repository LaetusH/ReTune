<script setup lang="ts">
import type { DeckInfo, LectureState } from '#shared/types/domain'

definePageMeta({ middleware: 'role', role: 'lecturer' })

const { t } = useI18n()
const route = useRoute()
const lectureId = computed(() => String(route.params.lectureId))
const apiError = useApiError()

const { data: lecture, error } = await useLecture(lectureId)
useHead({ title: () => t('presenter.title') })

const isLive = computed(() => lecture.value?.status === 'live')
const feedback = useLectureFeedback(lectureId)

/* ---------- Timer ---------- */
const { now } = useServerClock()
const elapsed = computed(() => {
  if (!lecture.value) return '0:00'
  const end = lecture.value.endedAt ? Date.parse(lecture.value.endedAt) : now.value
  return formatDuration(end - Date.parse(lecture.value.startedAt))
})

/* ---------- Slides ---------- */
const deck = computed(() => lecture.value?.deck ?? null)
const { doc } = usePdfDocument(() => (deck.value ? deckFileUrl(deck.value) : null))
const slides = useSlideControl(lectureId, {
  initial: () => lecture.value?.currentSlide ?? 0,
  pageCount: () => deck.value?.pageCount ?? 0,
})

/* ---------- Deck picker ---------- */
const courseId = computed(() => lecture.value?.course.id ?? '')
const { data: decks, refresh: refreshDecks } = await useFetch<DeckInfo[]>(() => `/api/courses/${courseId.value}/decks`, {
  default: () => [],
  immediate: !!courseId.value,
})
const pickerOpen = ref(false)
// Feedback sent before a deck switch is labelled with its deck.
provideSlideDecks(() => deck.value?.id ?? null, () => decks.value ?? [])

/* ---------- Join code on the presentation screen ---------- */
const joinCode = useJoinCodeOverlay(lectureId, 'presenter')
async function chooseDeck(deckId: string | null) {
  try {
    const updated = await $fetch<LectureState>(`/api/lectures/${lectureId.value}`, { method: 'PATCH', body: { deckId } })
    if (lecture.value) {
      lecture.value.deck = updated.deck
      lecture.value.currentSlide = updated.currentSlide
    }
    pickerOpen.value = false
  }
  catch (e) {
    apiError.notify(e)
  }
}

async function onUploaded(uploaded: DeckInfo) {
  await refreshDecks()
  if (!deck.value) await chooseDeck(uploaded.id)
}

/* ---------- Presentation window: on the other screen, fullscreen on the first key press or click ---------- */
const screen = usePresentationScreenPresenter(lectureId)
onMounted(primePresentationScreen)

function openScreen() {
  openPresentationScreen(lectureId.value)
}

async function onEnded() {
  if (lecture.value) await navigateTo(`/courses/${lecture.value.course.id}`)
}
</script>

<template>
  <div class="mx-auto flex max-w-[1920px] flex-col gap-4 p-4 lg:h-[calc(100dvh-3rem)]">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="apiError.message(error)"
    />
    <template v-else-if="lecture">
      <div class="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_480px] 2xl:grid-cols-[minmax(0,1fr)_520px]">
        <div class="flex min-h-0 flex-col gap-3">
          <!-- Title bar: only above the slides, so the feedback column runs from the top. -->
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div class="min-w-48 flex-1">
              <NuxtLink
                :to="`/courses/${lecture.course.id}`"
                class="inline-flex items-center gap-1 rounded text-sm font-medium text-muted transition-colors hover:text-default focus-visible:outline-2 focus-visible:outline-primary"
              >
                <UIcon
                  name="i-lucide-arrow-left"
                  class="size-4"
                />
                {{ lecture.course.title }}
              </NuxtLink>
              <div class="flex min-w-0 items-center gap-3">
                <h1 class="min-w-0 truncate text-xl font-bold tracking-tight text-highlighted">
                  {{ lecture.title || t('lecture.untitled') }}
                </h1>
                <LectureLiveBadge v-if="isLive" />
                <UBadge
                  v-else
                  color="neutral"
                  variant="subtle"
                >
                  {{ t('lecture.ended') }}
                </UBadge>
                <span
                  class="flex items-center gap-1.5 rounded-md bg-elevated px-2 py-0.5 font-mono text-sm text-muted tabular-nums"
                  :title="t('presenter.elapsed')"
                >
                  <UIcon
                    name="i-lucide-clock"
                    class="size-3.5"
                  />
                  <!-- The clock moves on between the server render and hydration. -->
                  <span
                    :aria-label="t('presenter.elapsed')"
                    data-testid="lecture-timer"
                    data-allow-mismatch="text"
                  >{{ elapsed }}</span>
                </span>
              </div>
            </div>
            <div class="flex max-w-full flex-wrap items-center gap-2">
              <UFieldGroup v-if="isLive && lecture.course.joinCode">
                <UButton
                  :icon="joinCode.visible.value ? 'i-lucide-eye' : 'i-lucide-eye-off'"
                  :color="joinCode.visible.value ? 'primary' : 'neutral'"
                  :variant="joinCode.visible.value ? 'solid' : 'outline'"
                  :aria-pressed="joinCode.visible.value"
                  :title="joinCode.visible.value ? t('presenter.hideJoinCodeOnScreen') : t('presenter.showJoinCodeOnScreen')"
                  data-testid="presenter-join-code"
                  @click="joinCode.toggle"
                >
                  <span class="text-sm font-normal">{{ t('presenter.joinCode') }}</span>
                  <span class="font-mono font-bold tracking-widest">{{ lecture.course.joinCode }}</span>
                </UButton>
                <CourseJoinQrPopover :code="lecture.course.joinCode" />
              </UFieldGroup>
              <UButton
                v-if="screen.state.value === 'windowed'"
                icon="i-lucide-maximize"
                :title="t('presenter.screenFullscreenHint')"
                data-testid="screen-fullscreen"
                @click="screen.goFullscreen()"
              >
                {{ t('presenter.screenFullscreen') }}
              </UButton>
              <UButton
                icon="i-lucide-monitor-up"
                color="neutral"
                variant="outline"
                :title="t('presenter.openScreenHint')"
                data-testid="open-screen"
                @click="openScreen"
              >
                {{ t('presenter.openScreen') }}
              </UButton>
              <UButton
                v-if="deck && isLive"
                icon="i-lucide-files"
                color="neutral"
                variant="outline"
                :title="t('presenter.chooseDeck')"
                @click="pickerOpen = true"
              >
                {{ t('presenter.changeDeck') }}
              </UButton>
              <USeparator
                v-if="isLive"
                orientation="vertical"
                class="mx-1 hidden h-6 sm:block"
              />
              <!-- v-show: the lecture.ended push can arrive before the end request returns. -->
              <LectureControls
                v-show="isLive"
                :course-id="lecture.course.id"
                :live-lecture="lecture.id"
                in-presenter
                @ended="onEnded"
              />
            </div>
          </div>

          <template v-if="deck">
            <div
              class="min-h-[40vh] flex-1 bg-slate-900 p-2 ring-1 ring-default"
              data-testid="current-slide"
            >
              <SlidesPdfSlide
                :doc="doc"
                :page-index="slides.index.value"
              />
            </div>
            <SlidesSlideControls
              :index="slides.index.value"
              :page-count="slides.pageCount.value"
              @next="slides.next"
              @prev="slides.prev"
              @go="slides.goTo"
            />
          </template>

          <!-- Feedback-only mode -->
          <UCard
            v-else-if="isLive"
            class="min-h-0"
            :ui="{ body: 'overflow-y-auto' }"
          >
            <template #header>
              <AppCardTitle
                icon="i-lucide-presentation"
                :title="t('presenter.chooseDeck')"
                :description="t('presenter.noSlides')"
              />
            </template>
            <div class="space-y-6">
              <SlidesDeckUpload
                :course-id="lecture.course.id"
                @uploaded="onUploaded"
              />
              <SlidesDeckList
                :decks="decks"
                selectable
                @select="chooseDeck"
                @updated="refreshDecks()"
              />
            </div>
          </UCard>
        </div>

        <div class="flex min-h-0 flex-col gap-4">
          <!-- A small preview, so the live feedback below gets most of the column. -->
          <div
            v-if="deck"
            class="flex items-end gap-3"
          >
            <div
              class="aspect-video w-1/2 shrink-0 bg-slate-900 p-1 ring-1 ring-default"
              data-testid="next-slide"
            >
              <SlidesPdfSlide
                :doc="doc"
                :page-index="slides.index.value + 1"
              />
            </div>
            <p class="text-xs font-medium tracking-wide text-muted uppercase">
              {{ t('presenter.nextSlide') }}
            </p>
          </div>
          <UCard
            class="min-h-0 flex-1"
            :ui="{ body: 'h-full overflow-y-auto' }"
          >
            <FeedbackPanel
              :aggregate="feedback.aggregate.value"
              :questions="feedback.questions.value"
              :summaries="feedback.groupSummaries.value"
              :examples="feedback.examples.value"
              :now="feedback.now.value"
              @answer="feedback.markAnswered"
              @moderate="feedback.setModeration"
              @split="feedback.splitQuestion"
            />
          </UCard>
        </div>
      </div>

      <UModal
        v-model:open="pickerOpen"
        :title="t('presenter.chooseDeck')"
      >
        <template #body>
          <div class="space-y-6">
            <SlidesDeckList
              :decks="decks"
              selectable
              :selected-id="deck?.id"
              @select="chooseDeck"
              @updated="refreshDecks()"
            />
            <SlidesDeckUpload
              :course-id="lecture.course.id"
              @uploaded="onUploaded"
            />
          </div>
        </template>
        <template #footer>
          <div class="flex w-full justify-between gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-eye-off"
              @click="chooseDeck(null)"
            >
              {{ t('presenter.stopSlides') }}
            </UButton>
            <UButton
              color="neutral"
              variant="outline"
              @click="pickerOpen = false"
            >
              {{ t('common.close') }}
            </UButton>
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
