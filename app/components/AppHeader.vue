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
  watch: [loggedIn],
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
  <header class="border-b border-default bg-default/80 backdrop-blur">
    <UContainer class="flex h-14 items-center justify-between gap-4">
      <NuxtLink
        :to="loggedIn ? '/dashboard' : '/'"
        class="flex items-center gap-2 text-lg font-bold"
      >
        <UIcon
          name="i-lucide-audio-waveform"
          class="size-6 text-primary"
        />
        {{ t('common.appName') }}
      </NuxtLink>

      <UDropdownMenu
        v-if="loggedIn && user"
        :items="items"
      >
        <UButton
          color="neutral"
          variant="ghost"
          trailing-icon="i-lucide-chevron-down"
          :aria-label="t('header.userMenu')"
          data-testid="user-menu"
        >
          <span class="max-w-40 truncate">{{ user.name }}</span>
          <UBadge
            :label="t(`roles.${user.role}`)"
            variant="subtle"
            size="sm"
          />
        </UButton>
      </UDropdownMenu>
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
