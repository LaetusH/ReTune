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
  <UContainer class="space-y-8 py-8 sm:py-10">
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="apiError.message(error)"
    />

    <template v-if="course">
      <AppPageHeader
        :title="course.title"
        :description="t('course.byOwner', { name: course.ownerName })"
        :back="{ to: '/dashboard', label: t('dashboard.yourCourses') }"
      >
        <template #badge>
          <LectureLiveBadge v-if="course.liveLecture" />
        </template>
      </AppPageHeader>

      <template v-if="course.isOwner">
        <div class="grid gap-6 lg:grid-cols-5">
          <UCard
            class="lg:col-span-3"
            :class="{ 'ring-2 ring-error/40': course.liveLecture }"
          >
            <template #header>
              <AppCardTitle
                :icon="course.liveLecture ? 'i-lucide-radio' : 'i-lucide-play'"
                :title="course.liveLecture ? t('lecture.liveNowOwner') : t('lecture.startTitle')"
                :description="course.liveLecture ? undefined : t('lecture.startDescription')"
              />
            </template>
            <LectureControls
              :course-id="course.id"
              :live-lecture="course.liveLecture"
              :decks="course.decks"
              @started="onStarted"
              @ended="refresh()"
            />
          </UCard>
          <UCard class="lg:col-span-2">
            <template #header>
              <AppCardTitle
                icon="i-lucide-user-plus"
                :title="t('course.inviteTitle')"
                :description="t('course.studentCount', { n: course.studentCount ?? 0 }, course.studentCount ?? 0)"
              />
            </template>
            <CourseJoinCodeDisplay :code="course.joinCode!" />
          </UCard>
        </div>

        <UCard>
          <template #header>
            <AppCardTitle
              icon="i-lucide-presentation"
              :title="t('slides.title')"
              :description="t('slides.description')"
            />
          </template>
          <div class="space-y-6">
            <SlidesDeckUpload
              :course-id="course.id"
              @uploaded="refresh()"
            />
            <SlidesDeckList
              :decks="course.decks ?? []"
              deletable
              proofread
              @deleted="refresh()"
              @updated="onDeckUpdated"
            />
          </div>
          <template
            v-if="course.decks?.length"
            #footer
          >
            <SlidesIgnoredTerms :course-id="course.id" />
          </template>
        </UCard>

        <UCard :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <AppCardTitle
              icon="i-lucide-history"
              :title="t('course.pastLectures')"
            />
          </template>
          <p
            v-if="!course.lectures?.length"
            class="px-4 py-6 text-center text-sm text-muted sm:px-6"
          >
            {{ t('course.noLectures') }}
          </p>
          <ul
            v-else
            class="divide-y divide-default"
          >
            <li
              v-for="lecture in course.lectures"
              :key="lecture.id"
              class="flex items-center justify-between gap-3 px-4 py-3 sm:px-6"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span class="truncate font-medium">{{ lecture.title || t('lecture.untitled') }}</span>
                <LectureLiveBadge v-if="lecture.status === 'live'" />
              </span>
              <span class="shrink-0 text-sm text-muted tabular-nums">{{ $d(new Date(lecture.startedAt), 'long') }}</span>
            </li>
          </ul>
        </UCard>
      </template>

      <template v-else>
        <UCard
          v-if="course.liveLecture"
          class="ring-2 ring-error/40"
        >
          <div class="flex flex-col items-center gap-4 py-6 text-center">
            <span class="flex size-14 items-center justify-center rounded-full bg-error/10 text-error">
              <UIcon
                name="i-lucide-radio"
                class="size-7"
              />
            </span>
            <p class="text-lg font-semibold text-highlighted">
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
        </UCard>
        <UEmpty
          v-else
          icon="i-lucide-calendar-clock"
          :description="t('course.noLiveLecture')"
          variant="naked"
          class="rounded-xl border border-dashed border-accented py-12"
        />
      </template>
    </template>
  </UContainer>
</template>
