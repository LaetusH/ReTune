<script setup lang="ts">
import type { ErrorCode } from '#shared/types/errors'

const { t } = useI18n()
useHead({ title: () => t('join.title') })

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const { loggedIn, user } = useUserSession()
const apiError = useApiError()
// Forwards the session cookie when this runs during SSR.
const requestFetch = useRequestFetch()

/**
 * Joins during SSR, so opening a join link (QR code) answers with a redirect to the
 * lecture instead of a spinner that waits for the app to load on the phone.
 * Anonymous visitors never get here: `auth.global.ts` sends them to the greeting.
 */
const { data: result } = await useAsyncData(`join:${code.value}`, async (): Promise<{ to: string } | { error: ErrorCode | 'lecturer' }> => {
  if (!loggedIn.value) return { error: 'unauthorized' }
  if (user.value?.role !== 'student') return { error: 'lecturer' }
  try {
    return { to: await joinCourse(code.value, requestFetch) }
  }
  catch (e) {
    const errorCode = apiError.code(e)
    return { error: errorCode === 'validation' ? 'invalid_join_code' : errorCode }
  }
})

if (result.value && 'to' in result.value) {
  await navigateTo(result.value.to, { replace: true, redirectCode: 302 })
}

const error = computed(() => {
  if (!result.value || !('error' in result.value)) return null
  return result.value.error === 'lecturer' ? t('join.lecturerCannotJoin') : apiError.messageFor(result.value.error)
})
</script>

<template>
  <UContainer class="flex min-h-[60dvh] items-center justify-center py-10">
    <UCard class="w-full max-w-md text-center">
      <template v-if="error">
        <UIcon
          name="i-lucide-circle-alert"
          class="mx-auto block size-10 text-error"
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
          class="mx-auto block size-10 animate-spin text-primary"
        />
        <p class="mt-3">
          {{ t('join.joining', { code }) }}
        </p>
      </template>
    </UCard>
  </UContainer>
</template>
