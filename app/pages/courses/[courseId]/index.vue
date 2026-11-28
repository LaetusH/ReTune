<script setup lang="ts">
import type { CourseDetail, DeckInfo, LectureState } from '#shared/types/domain'

const { t } = useI18n()
const route = useRoute()
const courseId = computed(() => String(route.params.courseId))

const { data: course, error, refresh } = await useFetch<CourseDetail>(() => `/api/courses/${courseId.value}`, { deep: true })
useLiveCourses(computed(() => (course.value ? [course.value] : [])), refresh)
// Proofreading runs in the background after an upload; its result is pushed to the owner.
useLiveDecks(() => (course.value?.isOwner ? course.value.id : null), () => course.value?.decks, refresh)

function onDeckUpdated(deck: DeckInfo) {
  replaceDeck(course.value?.decks, deck)
}

async function onStarted(lecture: LectureState) {
  await navigateTo(`/lectures/${lecture.id}/presenter`)
}
const apiError = useApiError()

useHead({ title: () => course.value?.title ?? t('course.title') })
</script>

<template>
  <UContainer class="space-y-8 py-8">
    <UButton
      to="/dashboard"
      variant="link"
      color="neutral"
      icon="i-lucide-arrow-left"
      class="px-0"
    >
      {{ t('common.back') }}
    </UButton>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="apiError.message(error)"
    />

    <template v-else-if="course">
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-3xl font-bold">
          {{ course.title }}
        </h1>
        <LectureLiveBadge v-if="course.liveLecture" />
      </div>
      <p class="text-muted">
        {{ t('course.byOwner', { name: course.ownerName }) }}
      </p>

      <template v-if="course.isOwner">
        <div class="grid gap-6 lg:grid-cols-2">
          <UCard>
            <template #header>
              <h2 class="font-semibold">
                {{ course.liveLecture ? t('lecture.liveNowOwner') : t('lecture.startTitle') }}
              </h2>
            </template>
            <LectureControls
              :course-id="course.id"
              :live-lecture="course.liveLecture"
              :decks="course.decks"
              @started="onStarted"
              @ended="refresh()"
            />
          </UCard>
          <UCard>
            <CourseJoinCodeDisplay :code="course.joinCode!" />
            <p class="mt-4 text-sm text-muted">
              {{ t('course.studentCount', { n: course.studentCount ?? 0 }, course.studentCount ?? 0) }}
            </p>
          </UCard>
        </div>

        <UCard>
          <template #header>
            <h2 class="font-semibold">
              {{ t('slides.title') }}
            </h2>
          </template>
          <div class="grid gap-6 lg:grid-cols-2">
            <SlidesDeckList
              :decks="course.decks ?? []"
              deletable
              proofread
              @deleted="refresh()"
              @updated="onDeckUpdated"
            />
            <SlidesDeckUpload
              :course-id="course.id"
              @uploaded="refresh()"
            />
          </div>
          <SlidesIgnoredTerms
            v-if="course.decks?.length"
            class="mt-6 border-t border-default pt-4"
            :course-id="course.id"
          />
        </UCard>

        <section>
          <h2 class="mb-3 text-lg font-semibold">
            {{ t('course.pastLectures') }}
          </h2>
          <p
            v-if="!course.lectures?.length"
            class="text-muted"
          >
            {{ t('course.noLectures') }}
          </p>
          <ul
            v-else
            class="divide-y divide-default rounded-lg border border-default"
          >
            <li
              v-for="lecture in course.lectures"
              :key="lecture.id"
              class="flex items-center justify-between gap-3 px-4 py-3"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span class="truncate">{{ lecture.title || t('lecture.untitled') }}</span>
                <LectureLiveBadge v-if="lecture.status === 'live'" />
              </span>
              <span class="shrink-0 text-sm text-muted">{{ $d(new Date(lecture.startedAt), 'long') }}</span>
            </li>
          </ul>
        </section>
      </template>

      <template v-else>
        <UCard>
          <div
            v-if="course.liveLecture"
            class="flex flex-col items-start gap-4"
          >
            <p class="font-medium">
              {{ t('course.liveNow') }}
            </p>
            <UButton
              :to="`/lectures/${course.liveLecture}`"
              icon="i-lucide-radio"
              size="xl"
            >
              {{ t('course.joinLive') }}
            </UButton>
          </div>
          <p
            v-else
            class="text-muted"
          >
            {{ t('course.noLiveLecture') }}
          </p>
        </UCard>
      </template>
    </template>
  </UContainer>
</template>
