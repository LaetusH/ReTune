<script setup lang="ts">
withDefaults(defineProps<{ size?: 'md' | 'lg' }>(), { size: 'md' })
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary text-inverted shadow-sm"
    :class="size === 'lg' ? 'size-12' : 'size-7'"
    aria-hidden="true"
  >
    <UIcon
      name="i-lucide-audio-waveform"
      :class="size === 'lg' ? 'size-7' : 'size-4.5'"
    />
  </span>
</template>
