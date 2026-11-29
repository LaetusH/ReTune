<script setup lang="ts">
import type { CourseSummary } from '#shared/types/domain'

const { t } = useI18n()
useHead({ title: () => t('dashboard.title') })

const { user } = useUserSession()
const isLecturer = computed(() => user.value?.role === 'lecturer')
const toast = useToast()

const { data: courses, refresh, status } = await useFetch<CourseSummary[]>('/api/courses', { default: () => [], deep: true })
useLiveCourses(courses, refresh)

async function onCreated(course: CourseSummary) {
  toast.add({ title: t('course.create.success', { title: course.title }), color: 'success', icon: 'i-lucide-check' })
  await navigateTo(`/courses/${course.id}`)
}

async function onJoined(course: CourseSummary) {
  toast.add({ title: t('course.join.success', { title: course.title }), color: 'success', icon: 'i-lucide-check' })
  await refresh()
}
</script>

<template>
  <UContainer class="space-y-8 py-8 sm:py-10">
    <AppPageHeader
      :title="t('dashboard.welcome', { name: user?.name ?? '' })"
      :description="isLecturer ? t('dashboard.lecturerIntro') : t('dashboard.studentIntro')"
    />

    <UCard :ui="{ body: 'sm:p-5' }">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div class="flex items-center gap-3 lg:w-64 lg:shrink-0">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <UIcon
              :name="isLecturer ? 'i-lucide-plus' : 'i-lucide-ticket'"
              class="size-5"
            />
          </span>
          <h2 class="font-semibold text-highlighted">
            {{ isLecturer ? t('course.create.title') : t('course.join.title') }}
          </h2>
        </div>
        <CourseCreateCourseForm
          v-if="isLecturer"
          class="flex-1"
          @created="onCreated"
        />
        <CourseJoinCourseForm
          v-else
          class="flex-1"
          @joined="onJoined"
        />
      </div>
    </UCard>

    <section class="space-y-4">
      <h2 class="flex items-center gap-2 text-lg font-semibold text-highlighted">
        {{ t('dashboard.yourCourses') }}
        <UBadge
          v-if="courses.length"
          color="neutral"
          variant="subtle"
          size="sm"
        >
          {{ $n(courses.length, 'integer') }}
        </UBadge>
      </h2>
      <UEmpty
        v-if="status === 'success' && !courses.length"
        icon="i-lucide-library"
        :description="isLecturer ? t('dashboard.noCoursesLecturer') : t('dashboard.noCoursesStudent')"
        variant="naked"
        class="rounded-xl border border-dashed border-accented py-12"
        data-testid="no-courses"
      />
      <div
        v-else
        class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <CourseCard
          v-for="course in courses"
          :key="course.id"
          :course="course"
          :show-join-live="!isLecturer"
        />
      </div>
    </section>
  </UContainer>
</template>
