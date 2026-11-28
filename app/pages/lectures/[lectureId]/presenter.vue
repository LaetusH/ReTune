<script setup lang="ts">
definePageMeta({ middleware: 'role', role: 'lecturer' })

const { t } = useI18n()
const route = useRoute()
const lectureId = computed(() => String(route.params.lectureId))
const apiError = useApiError()

const { data: lecture, error } = await useLecture(lectureId)
useHead({ title: () => t('presenter.title') })

const { now } = useServerClock()
const elapsed = computed(() => {
  if (!lecture.value) return '0:00'
  const end = lecture.value.endedAt ? Date.parse(lecture.value.endedAt) : now.value
  return formatDuration(end - Date.parse(lecture.value.startedAt))
})
const isLive = computed(() => lecture.value?.status === 'live')
const feedback = useLectureFeedback(lectureId)

async function onEnded() {
  if (lecture.value) await navigateTo(`/courses/${lecture.value.course.id}`)
}
</script>

<template>
  <div class="mx-auto max-w-[1800px] space-y-4 p-4">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="apiError.message(error)"
    />
    <template v-else-if="lecture">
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
        <div class="flex items-center gap-4">
          <span
            class="font-mono text-lg tabular-nums"
            :aria-label="t('presenter.elapsed')"
            data-testid="lecture-timer"
          >{{ elapsed }}</span>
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

      <!-- Feedback-only mode (slides are added in M6). -->
      <div class="grid gap-4 lg:grid-cols-[1fr_420px]">
        <UCard>
          <p class="text-muted">
            {{ t('presenter.noSlides') }}
          </p>
        </UCard>
        <UCard>
          <FeedbackPanel
            :aggregate="feedback.aggregate.value"
            :questions="feedback.questions.value"
            @answer="feedback.markAnswered"
          />
        </UCard>
      </div>
    </template>
  </div>
</template>
