<script setup lang="ts">
import type { CourseSummary } from '#shared/types/domain'

const props = defineProps<{
  course: CourseSummary
  /** Show the "Join live lecture" call to action (student view). */
  showJoinLive?: boolean
}>()

const { t } = useI18n()
const isLive = computed(() => !!props.course.liveLecture)
</script>

<template>
  <UCard
    class="flex h-full flex-col"
    :ui="{ body: 'flex-1' }"
    data-testid="course-card"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <NuxtLink
          :to="`/courses/${course.id}`"
          class="block truncate text-lg font-semibold hover:underline"
        >
          {{ course.title }}
        </NuxtLink>
        <p class="truncate text-sm text-muted">
          {{ t('course.byOwner', { name: course.ownerName }) }}
        </p>
      </div>
      <LectureLiveBadge v-if="isLive" />
    </div>
    <p
      v-if="course.joinCode"
      class="mt-3 text-sm text-muted"
    >
      {{ t('course.joinCodeLabel') }}
      <span class="font-mono font-semibold tracking-widest text-default">{{ course.joinCode }}</span>
    </p>

    <template
      v-if="showJoinLive && course.liveLecture"
      #footer
    >
      <UButton
        :to="`/lectures/${course.liveLecture}`"
        icon="i-lucide-radio"
        block
        size="lg"
      >
        {{ t('course.joinLive') }}
      </UButton>
    </template>
  </UCard>
</template>
