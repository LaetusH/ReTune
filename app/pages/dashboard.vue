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
  <UContainer class="space-y-8 py-8">
    <div>
      <h1 class="text-2xl font-bold">
        {{ t('dashboard.welcome', { name: user?.name ?? '' }) }}
      </h1>
      <p class="text-muted">
        {{ isLecturer ? t('dashboard.lecturerIntro') : t('dashboard.studentIntro') }}
      </p>
    </div>

    <UCard>
      <template #header>
        <h2 class="font-semibold">
          {{ isLecturer ? t('course.create.title') : t('course.join.title') }}
        </h2>
      </template>
      <CourseCreateCourseForm
        v-if="isLecturer"
        @created="onCreated"
      />
      <CourseJoinCourseForm
        v-else
        @joined="onJoined"
      />
    </UCard>

    <section>
      <h2 class="mb-4 text-lg font-semibold">
        {{ t('dashboard.yourCourses') }}
      </h2>
      <p
        v-if="status === 'success' && !courses.length"
        class="text-muted"
        data-testid="no-courses"
      >
        {{ isLecturer ? t('dashboard.noCoursesLecturer') : t('dashboard.noCoursesStudent') }}
      </p>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
