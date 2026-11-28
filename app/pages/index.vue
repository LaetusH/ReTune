<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('greeting.title') })
</script>

<template>
  <UContainer class="py-12">
    <h1 class="text-3xl font-bold">
      {{ t('common.appName') }}
    </h1>
  </UContainer>
</template>
