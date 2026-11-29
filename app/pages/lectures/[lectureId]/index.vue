<script setup lang="ts">
import type { FeedbackSignal } from '#shared/types/domain'

const { t } = useI18n()
const route = useRoute()
const lectureId = computed(() => String(route.params.lectureId))
const apiError = useApiError()

const { data: lecture, error } = await useLecture(lectureId)

// The owner presents; students give feedback here.
if (lecture.value?.isOwner) {
  await navigateTo(`/lectures/${lectureId.value}/presenter`, { replace: true })
}

useHead({ title: () => lecture.value?.title || lecture.value?.course.title || t('lecture.title') })
const sender = useFeedbackSender(lectureId)
const isLive = computed(() => lecture.value?.status === 'live' && !sender.ended.value)
const questionForm = useTemplateRef<{ focus: () => void }>('questionForm')
const example = useExampleRequest(lectureId)

/** The slide a question / "Need an example" refers to: null = the current one, or an earlier one. */
const referencedSlide = ref<number | null>(null)
const deck = computed(() => lecture.value?.deck ?? null)
// Only loaded once an earlier slide is picked, for its preview.
const { doc } = usePdfDocument(() => (deck.value && referencedSlide.value !== null ? deckFileUrl(deck.value) : null))
// Slide numbers of the old deck mean nothing in a new one.
watch(() => deck.value?.id, () => {
  referencedSlide.value = null
  example.dismiss()
})
// The presenter went back to (or before) the chosen slide: it is no longer an earlier one. The picker
// does this itself, but it is not shown on the first slide, so a jump back to slide 1 must reset it here.
watch(() => lecture.value?.currentSlide, (current) => {
  if (referencedSlide.value !== null && (current === undefined || referencedSlide.value >= current)) referencedSlide.value = null
})

/** Sends "Need an example" for `slideIndex` (null: the current slide) and shows its progress and result. */
async function sendExampleRequest(slideIndex: number | null) {
  const created = await sender.send('need_example', slideIndex)
  if (created) {
    referencedSlide.value = null
    example.track(created.event)
  }
}

/**
 * "Need an example": with no example of that slide on screen, the ones the student got before come
 * back first (nothing is sent); otherwise, or if there are none, another one is requested.
 */
async function requestExample() {
  const slideIndex = referencedSlide.value ?? lecture.value?.currentSlide ?? 0
  if (!example.isShowing({ deckId: deck.value?.id ?? null, slideIndex }) && await example.showPrevious(referencedSlide.value)) {
    referencedSlide.value = null
    return
  }
  await sendExampleRequest(referencedSlide.value)
}

/** "Request another example" for the slide whose examples are shown. */
async function requestAnotherExample() {
  const shown = example.slide.value?.slideIndex ?? null
  const current = lecture.value?.currentSlide ?? 0
  await sendExampleRequest(shown !== null && shown < current ? shown : null)
}

async function onSend(type: FeedbackSignal) {
  if (type === 'need_example') return requestExample()
  await sender.send(type)
}

async function onAsk(text: string) {
  const sent = await sender.ask(text, referencedSlide.value)
  if (sent) referencedSlide.value = null
  return sent
}
</script>

<template>
  <UContainer class="max-w-xl space-y-5 py-6">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="apiError.message(error)"
    />
    <template v-else-if="lecture">
      <div class="space-y-1">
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
        <div class="flex items-center gap-3">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ lecture.title || t('lecture.untitled') }}
          </h1>
          <LectureLiveBadge v-if="isLive" />
        </div>
      </div>

      <UCard
        v-if="!isLive"
        data-testid="lecture-ended"
      >
        <div class="flex flex-col items-center gap-3 py-6 text-center">
          <span class="flex size-14 items-center justify-center rounded-full bg-success/10 text-success">
            <UIcon
              name="i-lucide-circle-check"
              class="size-7"
            />
          </span>
          <p class="text-lg font-semibold text-highlighted">
            {{ t('lecture.ended') }}
          </p>
          <p class="text-muted">
            {{ t('lecture.endedThanks') }}
          </p>
          <UButton
            to="/dashboard"
            color="neutral"
            variant="outline"
            icon="i-lucide-layout-grid"
          >
            {{ t('join.toDashboard') }}
          </UButton>
        </div>
      </UCard>

      <template v-else>
        <UCard
          v-if="deck && lecture.currentSlide > 0"
          :ui="{ body: 'p-3 sm:p-3' }"
        >
          <FeedbackSlidePicker
            v-model="referencedSlide"
            :current-slide="lecture.currentSlide"
            :doc="doc"
          />
        </UCard>
        <section
          class="space-y-2"
          :aria-label="t('feedback.studentHeading')"
        >
          <p class="text-sm text-muted">
            {{ t('feedback.studentHint') }}
          </p>
          <FeedbackButtons
            :cooldowns="sender.cooldowns.value"
            :sending="sender.sending.value"
            @send="onSend"
            @ask="questionForm?.focus()"
          />
        </section>
        <FeedbackExampleList
          v-if="example.shown.value.length"
          :examples="example.shown.value"
          :cooldown="sender.cooldowns.value.need_example"
          :sending="sender.sending.value.includes('need_example')"
          :asking-lecturer="example.askingLecturer.value"
          @another="requestAnotherExample"
          @dismiss="example.dismiss"
          @ask-lecturer="example.askLecturer"
        />
        <UCard>
          <FeedbackQuestionForm
            ref="questionForm"
            :send="onAsk"
          />
        </UCard>
      </template>
    </template>
  </UContainer>
</template>
