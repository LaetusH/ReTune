<script setup lang="ts">
import type { CourseSummary } from '#shared/types/domain'

const { t } = useI18n()
useHead({ title: () => t('join.title') })

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const { loggedIn, user } = useUserSession()
const apiError = useApiError()
const error = ref<string | null>(null)

onMounted(async () => {
  if (!loggedIn.value) {
    await navigateTo({ path: '/', query: { redirect: route.fullPath } })
    return
  }
  if (user.value?.role !== 'student') {
    error.value = t('join.lecturerCannotJoin')
    return
  }
  try {
    const course = await $fetch<CourseSummary>('/api/courses/join', { method: 'POST', body: { code: code.value } })
    await navigateTo(course.liveLecture ? `/lectures/${course.liveLecture}` : `/courses/${course.id}`, { replace: true })
  }
  catch (e) {
    error.value = apiError.code(e) === 'validation' ? t('errors.invalid_join_code') : apiError.message(e)
  }
})
</script>

<template>
  <UContainer class="flex min-h-[60dvh] items-center justify-center py-10">
    <UCard class="w-full max-w-md text-center">
      <template v-if="error">
        <UIcon
          name="i-lucide-circle-alert"
          class="mx-auto size-10 text-error"
        />
        <p
          class="mt-3 font-medium"
          data-testid="join-error"
        >
          {{ error }}
        </p>
        <UButton
          to="/dashboard"
          class="mt-6"
          variant="outline"
        >
          {{ t('join.toDashboard') }}
        </UButton>
      </template>
      <template v-else>
        <UIcon
          name="i-lucide-loader-circle"
          class="mx-auto size-10 animate-spin text-primary"
        />
        <p class="mt-3">
          {{ t('join.joining', { code }) }}
        </p>
      </template>
    </UCard>
  </UContainer>
</template>
