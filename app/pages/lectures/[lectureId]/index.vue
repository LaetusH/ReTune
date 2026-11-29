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
  <UContainer class="max-w-xl space-y-6 py-6">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="apiError.message(error)"
    />
    <template v-else-if="lecture">
      <div>
        <NuxtLink
          :to="`/courses/${lecture.course.id}`"
          class="text-sm text-muted hover:underline"
        >
          {{ lecture.course.title }}
        </NuxtLink>
        <div class="mt-1 flex items-center gap-3">
          <h1 class="text-2xl font-bold">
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
          <UIcon
            name="i-lucide-circle-check"
            class="size-10 text-muted"
          />
          <p class="text-lg font-semibold">
            {{ t('lecture.ended') }}
          </p>
          <p class="text-muted">
            {{ t('lecture.endedThanks') }}
          </p>
          <UButton
            to="/dashboard"
            variant="outline"
          >
            {{ t('join.toDashboard') }}
          </UButton>
        </div>
      </UCard>

      <template v-else>
        <UCard v-if="deck && lecture.currentSlide > 0">
          <FeedbackSlidePicker
            v-model="referencedSlide"
            :current-slide="lecture.currentSlide"
            :doc="doc"
          />
        </UCard>
        <FeedbackButtons
          :cooldowns="sender.cooldowns.value"
          :sending="sender.sending.value"
          @send="onSend"
          @ask="questionForm?.focus()"
        />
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
