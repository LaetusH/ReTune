<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

type Preference = 'system' | 'light' | 'dark'

const { t } = useI18n()
const colorMode = useColorMode()

const icons: Record<Preference, string> = {
  system: 'i-lucide-monitor',
  light: 'i-lucide-sun',
  dark: 'i-lucide-moon',
}

const preference = computed(() => (colorMode.preference in icons ? colorMode.preference : 'system') as Preference)

const items = computed<DropdownMenuItem[]>(() => (['system', 'light', 'dark'] as const).map(value => ({
  label: t(`header.theme.${value}`),
  icon: icons[value],
  type: 'checkbox' as const,
  checked: preference.value === value,
  onSelect: () => {
    colorMode.preference = value
  },
})))
</script>

<template>
  <ClientOnly>
    <UDropdownMenu
      :items="items"
      :content="{ align: 'end' }"
    >
      <UButton
        :icon="icons[preference]"
        color="neutral"
        variant="ghost"
        :aria-label="t('header.theme.label')"
        data-testid="color-mode"
      />
    </UDropdownMenu>
    <template #fallback>
      <div class="size-8" />
    </template>
  </ClientOnly>
</template>
