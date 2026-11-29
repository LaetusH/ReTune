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

function openScreen() {
  openPresentationScreen(lectureId.value)
}

async function onEnded() {
  if (lecture.value) await navigateTo(`/courses/${lecture.value.course.id}`)
}
</script>

<template>
  <div class="mx-auto flex max-w-[1920px] flex-col gap-4 p-4 lg:h-[calc(100dvh-3.5rem)]">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="apiError.message(error)"
    />
    <template v-else-if="lecture">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="min-w-0">
          <NuxtLink
            :to="`/courses/${lecture.course.id}`"
            class="text-sm text-muted hover:underline"
          >
            {{ lecture.course.title }}
          </NuxtLink>
          <div class="flex items-center gap-3">
            <h1 class="truncate text-xl font-bold">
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
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <span
            class="font-mono text-lg tabular-nums"
            :aria-label="t('presenter.elapsed')"
            data-testid="lecture-timer"
          >{{ elapsed }}</span>
          <UButton
            v-if="isLive && lecture.course.joinCode"
            :icon="joinCode.visible.value ? 'i-lucide-eye' : 'i-lucide-eye-off'"
            :color="joinCode.visible.value ? 'primary' : 'neutral'"
            :variant="joinCode.visible.value ? 'solid' : 'outline'"
            size="lg"
            :aria-pressed="joinCode.visible.value"
            :title="joinCode.visible.value ? t('presenter.hideJoinCodeOnScreen') : t('presenter.showJoinCodeOnScreen')"
            data-testid="presenter-join-code"
            @click="joinCode.toggle"
          >
            <span class="text-sm font-normal">{{ t('presenter.joinCode') }}</span>
            <span class="font-mono font-bold tracking-widest">{{ lecture.course.joinCode }}</span>
          </UButton>
          <CourseJoinQrPopover
            v-if="isLive && lecture.course.joinCode"
            :code="lecture.course.joinCode"
            size="lg"
          />
          <UButton
            icon="i-lucide-monitor-up"
            color="neutral"
            variant="outline"
            size="lg"
            data-testid="open-screen"
            @click="openScreen"
          >
            {{ t('presenter.openScreen') }}
          </UButton>
          <UButton
            v-if="deck && isLive"
            icon="i-lucide-files"
            color="neutral"
            variant="ghost"
            size="lg"
            @click="pickerOpen = true"
          >
            {{ t('presenter.changeDeck') }}
          </UButton>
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

      <!-- With slides -->
      <div
        v-if="deck"
        class="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]"
      >
        <div class="flex min-h-0 flex-col gap-3">
          <div
            class="min-h-[40vh] flex-1 rounded-lg bg-elevated p-2"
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
        </div>
        <div class="flex min-h-0 flex-col gap-4">
          <div>
            <p class="mb-1 text-sm font-medium text-muted">
              {{ t('presenter.nextSlide') }}
            </p>
            <div
              class="aspect-video rounded-lg bg-elevated p-1"
              data-testid="next-slide"
            >
              <SlidesPdfSlide
                :doc="doc"
                :page-index="slides.index.value + 1"
              />
            </div>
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

      <!-- Feedback-only mode -->
      <div
        v-else
        class="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]"
      >
        <UCard v-if="isLive">
          <template #header>
            <h2 class="font-semibold">
              {{ t('presenter.chooseDeck') }}
            </h2>
            <p class="text-sm text-muted">
              {{ t('presenter.noSlides') }}
            </p>
          </template>
          <div class="space-y-6">
            <SlidesDeckList
              :decks="decks"
              selectable
              @select="chooseDeck"
              @updated="refreshDecks()"
            />
            <SlidesDeckUpload
              :course-id="lecture.course.id"
              @uploaded="onUploaded"
            />
          </div>
        </UCard>
        <div v-else />
        <UCard
          class="min-h-0"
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
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-eye-off"
              @click="chooseDeck(null)"
            >
              {{ t('presenter.stopSlides') }}
            </UButton>
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
