<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('dashboard.title') })
const { user } = useUserSession()
</script>

<template>
  <UContainer class="py-8">
    <h1 class="text-2xl font-bold">
      {{ t('dashboard.welcome', { name: user?.name ?? '' }) }}
    </h1>
  </UContainer>
</template>
