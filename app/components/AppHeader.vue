<script setup lang="ts">
import type { DropdownMenuItem, FormSubmitEvent } from '@nuxt/ui'
import type { SetPinInput } from '#shared/schemas/auth'
import { setPinSchema } from '#shared/schemas/auth'
import type { Me } from '#shared/types/domain'

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { loggedIn, user, clear } = useUserSession()

const { data: me, refresh: refreshMe } = useFetch<Me>('/api/me', {
  key: 'me',
  immediate: loggedIn.value,
  watch: false,
})
// Load it again after logging in; after logging out the request would only fail with a 401.
watch(loggedIn, (value) => {
  if (value) refreshMe()
})
const hasPin = computed(() => me.value?.hasPin ?? false)

const pinOpen = ref(false)
const logoutOpen = ref(false)
const pinState = reactive<SetPinInput>({ pin: '', currentPin: '' })
const pinSaving = ref(false)
const validatePin = useFormValidation(setPinSchema)

const items = computed<DropdownMenuItem[][]>(() => [
  [{ label: user.value?.name ?? '', type: 'label', icon: 'i-lucide-user' }],
  [{
    label: hasPin.value ? t('header.changePin') : t('header.setPin'),
    icon: 'i-lucide-key-round',
    onSelect: () => {
      pinState.pin = ''
      pinState.currentPin = ''
      pinOpen.value = true
    },
  }],
  [{
    label: t('header.logout'),
    icon: 'i-lucide-log-out',
    color: 'error',
    onSelect: () => {
      if (hasPin.value) logout()
      else logoutOpen.value = true
    },
  }],
])

async function savePin(event: FormSubmitEvent<SetPinInput>) {
  pinSaving.value = true
  try {
    await $fetch('/api/auth/pin', { method: 'POST', body: event.data })
    pinOpen.value = false
    toast.add({ title: t('header.pinSaved'), color: 'success', icon: 'i-lucide-check' })
    await refreshMe()
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    pinSaving.value = false
  }
}

async function logout() {
  logoutOpen.value = false
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/')
}
</script>

<template>
  <!-- h-12 includes the border: pages fill the rest with calc(100dvh - 3rem). -->
  <header class="sticky top-0 z-40 h-12 border-b border-default bg-default/80 backdrop-blur">
    <UContainer class="flex h-full items-center justify-between gap-4">
      <NuxtLink
        :to="loggedIn ? '/dashboard' : '/'"
        class="flex items-center gap-2 rounded-md text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-primary"
      >
        <AppLogo />
        {{ t('common.appName') }}
      </NuxtLink>

      <div class="flex items-center gap-1">
        <AppColorModeMenu />
        <UDropdownMenu
          v-if="loggedIn && user"
          :items="items"
          :content="{ align: 'end' }"
        >
          <UButton
            color="neutral"
            variant="ghost"
            trailing-icon="i-lucide-chevron-down"
            :aria-label="t('header.userMenu')"
            data-testid="user-menu"
          >
            <UIcon
              name="i-lucide-circle-user"
              class="size-5 shrink-0 sm:hidden"
            />
            <span class="hidden max-w-40 truncate sm:inline">{{ user.name }}</span>
            <UBadge
              :label="t(`roles.${user.role}`)"
              color="neutral"
              variant="subtle"
              size="sm"
              class="hidden sm:inline-flex"
            />
          </UButton>
        </UDropdownMenu>
      </div>
    </UContainer>

    <UModal
      v-model:open="pinOpen"
      :title="hasPin ? t('header.changePin') : t('header.setPin')"
      :description="t('header.pinDescription')"
    >
      <template #body>
        <UForm
          :state="pinState"
          :validate="validatePin"
          class="space-y-4"
          @submit="savePin"
        >
          <UFormField
            v-if="hasPin"
            :label="t('header.currentPin')"
            name="currentPin"
          >
            <UInput
              v-model="pinState.currentPin"
              type="password"
              inputmode="numeric"
              autocomplete="current-password"
              maxlength="8"
              class="w-full"
            />
          </UFormField>
          <UFormField
            :label="t('header.newPin')"
            name="pin"
            :hint="t('greeting.pinHint')"
          >
            <UInput
              v-model="pinState.pin"
              type="password"
              inputmode="numeric"
              autocomplete="new-password"
              maxlength="8"
              class="w-full"
            />
          </UFormField>
          <div class="flex justify-end gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              @click="pinOpen = false"
            >
              {{ t('common.cancel') }}
            </UButton>
            <UButton
              type="submit"
              :loading="pinSaving"
            >
              {{ t('common.save') }}
            </UButton>
          </div>
        </UForm>
      </template>
    </UModal>

    <UModal
      v-model:open="logoutOpen"
      :title="t('header.logoutTitle')"
      :description="t('header.logoutWarning')"
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="logoutOpen = false"
          >
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            color="error"
            data-testid="confirm-logout"
            @click="logout"
          >
            {{ t('header.logout') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </header>
</template>
