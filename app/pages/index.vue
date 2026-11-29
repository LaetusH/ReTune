<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { EnterInput } from '#shared/schemas/auth'
import { enterSchema } from '#shared/schemas/auth'
import type { PublicUser, Role } from '#shared/types/domain'
import { safeRedirect } from '#shared/utils/redirect'

const { t } = useI18n()
useHead({ title: () => t('greeting.title') })

const route = useRoute()
const { fetch: refreshSession } = useUserSession()
const apiError = useApiError()
const validateInput = useFormValidation(enterSchema)

const state = reactive<EnterInput>({ name: '', role: 'student', pin: '' })
const showPin = ref(false)
// A PIN typed into the collapsed field is not sent, so it must not block the form either.
const validate = (input: EnterInput) => validateInput({ ...input, pin: showPin.value ? input.pin : undefined })
const submitting = ref(false)
const formError = ref<string | null>(null)
/**
 * True once the page's JavaScript runs. Until then the submit button stays disabled:
 * a native form submit would only reload the page (e.g. when scripts fail to load).
 * Browser tests also wait for it.
 */
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
})

const roles: Array<{ value: Role, icon: string }> = [
  { value: 'student', icon: 'i-lucide-graduation-cap' },
  { value: 'lecturer', icon: 'i-lucide-presentation' },
]

async function onSubmit(event: FormSubmitEvent<EnterInput>) {
  submitting.value = true
  formError.value = null
  const target = safeRedirect(route.query.redirect) ?? '/dashboard'
  const joinCode = joinCodeFromPath(target)
  // Coming from a join link / QR code: fetch the lecture page's code while logging in.
  if (joinCode) void preloadRouteComponents('/lectures/_')
  try {
    const user = await $fetch<PublicUser>('/api/auth/enter', {
      method: 'POST',
      body: { ...event.data, pin: showPin.value ? event.data.pin : undefined },
    })
    if (joinCode && user.role === 'student') {
      // Join right here, alongside the session refresh (the cookie is already set),
      // instead of loading the join page first. On failure the join page retries and
      // shows the error.
      const [destination] = await Promise.all([joinCourse(joinCode).catch(() => target), refreshSession()])
      await navigateTo(destination, { replace: true })
      return
    }
    await refreshSession()
    await navigateTo(target)
  }
  catch (error) {
    const code = apiError.code(error)
    if (code === 'pin_required') {
      showPin.value = true
      formError.value = t('greeting.errors.pinRequired')
    }
    else if (code === 'name_taken') {
      formError.value = t('greeting.errors.nameTaken')
    }
    else {
      formError.value = apiError.message(error)
    }
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <UContainer class="flex min-h-[calc(100dvh-3rem)] flex-col items-center justify-center py-10">
    <div class="w-full max-w-md">
      <div class="mb-6 flex flex-col items-center gap-4 text-center">
        <AppLogo size="lg" />
        <div>
          <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">
            {{ t('greeting.heading', { app: t('common.appName') }) }}
          </h1>
          <p class="mt-1.5 text-muted">
            {{ t('greeting.intro') }}
          </p>
        </div>
      </div>
      <UCard :ui="{ body: 'sm:p-6' }">
        <UForm
          :state="state"
          :validate="validate"
          class="space-y-5"
          data-testid="greeting-form"
          :data-hydrated="hydrated"
          @submit="onSubmit"
        >
          <UFormField
            :label="t('greeting.name')"
            name="name"
            :hint="t('greeting.nameHint')"
            required
          >
            <UInput
              v-model="state.name"
              autocomplete="nickname"
              class="w-full"
              size="xl"
              :placeholder="t('greeting.namePlaceholder')"
            />
          </UFormField>

          <UFormField
            :label="t('greeting.role')"
            name="role"
            required
          >
            <div
              class="grid grid-cols-2 gap-3"
              role="radiogroup"
              :aria-label="t('greeting.role')"
            >
              <button
                v-for="option in roles"
                :key="option.value"
                type="button"
                role="radio"
                :aria-checked="state.role === option.value"
                class="relative flex flex-col items-center gap-2 rounded-lg border-2 p-4 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                :class="state.role === option.value ? 'border-primary bg-primary/5' : 'border-default hover:border-accented hover:bg-elevated/50'"
                @click="state.role = option.value"
              >
                <UIcon
                  v-if="state.role === option.value"
                  name="i-lucide-circle-check"
                  class="absolute top-2 right-2 size-5 text-primary"
                />
                <span
                  class="flex size-12 items-center justify-center rounded-full transition-colors"
                  :class="state.role === option.value ? 'bg-primary text-inverted' : 'bg-elevated text-muted'"
                >
                  <UIcon
                    :name="option.icon"
                    class="size-6"
                  />
                </span>
                <span class="font-semibold">{{ t(`greeting.roles.${option.value}.title`) }}</span>
                <span class="text-xs text-muted">{{ t(`greeting.roles.${option.value}.description`) }}</span>
              </button>
            </div>
          </UFormField>

          <div>
            <UButton
              variant="link"
              color="neutral"
              class="px-0"
              :icon="showPin ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
              :aria-expanded="showPin"
              @click="showPin = !showPin"
            >
              {{ t('greeting.pinToggle') }}
            </UButton>
            <UFormField
              v-if="showPin"
              :label="t('greeting.pin')"
              name="pin"
              :hint="t('greeting.pinHint')"
              class="mt-2"
            >
              <UInput
                v-model="state.pin"
                type="password"
                inputmode="numeric"
                autocomplete="current-password"
                maxlength="8"
                class="w-full"
              />
            </UFormField>
          </div>

          <UAlert
            v-if="formError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="formError"
            data-testid="greeting-error"
          />

          <UButton
            type="submit"
            size="xl"
            block
            :loading="submitting || !hydrated"
            :disabled="!hydrated"
          >
            {{ t('greeting.submit') }}
          </UButton>
        </UForm>
      </UCard>
    </div>
  </UContainer>
</template>
