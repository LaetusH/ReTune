<script setup lang="ts">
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
const isLive = computed(() => lecture.value?.status === 'live')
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

      <div
        v-else
        data-testid="feedback-area"
      />
    </template>
  </UContainer>
</template>
