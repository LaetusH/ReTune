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
    class="group relative flex h-full flex-col transition hover:shadow-md hover:ring-accented has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-primary"
    :class="{ 'ring-error/40': isLive }"
    :ui="{ body: 'flex-1' }"
    data-testid="course-card"
  >
    <div class="flex items-start gap-3">
      <span
        class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
        aria-hidden="true"
      >
        <UIcon
          name="i-lucide-book-open"
          class="size-5"
        />
      </span>
      <div class="min-w-0 flex-1">
        <!-- The link covers the whole card (after:inset-0); the live button sits above it. -->
        <NuxtLink
          :to="`/courses/${course.id}`"
          class="block truncate text-base font-semibold text-highlighted after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
        >
          {{ course.title }}
        </NuxtLink>
        <p class="truncate text-sm text-muted">
          {{ t('course.byOwner', { name: course.ownerName }) }}
        </p>
      </div>
      <LectureLiveBadge v-if="isLive" />
      <UIcon
        v-else
        name="i-lucide-chevron-right"
        class="size-5 shrink-0 text-dimmed transition-transform group-hover:translate-x-0.5"
      />
    </div>
    <p
      v-if="course.joinCode"
      class="mt-4 flex items-center gap-2 text-sm text-muted"
    >
      {{ t('course.joinCodeLabel') }}
      <span class="rounded bg-elevated px-1.5 py-0.5 font-mono font-semibold tracking-widest text-default">{{ course.joinCode }}</span>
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
        class="relative z-10"
      >
        {{ t('course.joinLive') }}
      </UButton>
    </template>
  </UCard>
</template>
