<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <UBadge
    color="error"
    variant="solid"
    class="gap-1.5"
    data-testid="live-badge"
  >
    <span class="relative flex size-2">
      <span class="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
      <span class="relative inline-flex size-2 rounded-full bg-white" />
    </span>
    {{ t('lecture.live') }}
  </UBadge>
</template>
