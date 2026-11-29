<script setup lang="ts">
/** Card header: icon, title and an optional one-line description, with room for actions. */
defineProps<{
  title: string
  icon?: string
  description?: string
}>()
</script>

<template>
  <div class="flex items-center justify-between gap-3">
    <div class="flex min-w-0 items-center gap-3">
      <span
        v-if="icon"
        class="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
        aria-hidden="true"
      >
        <UIcon
          :name="icon"
          class="size-4"
        />
      </span>
      <div class="min-w-0">
        <h2 class="font-semibold text-highlighted">
          {{ title }}
        </h2>
        <p
          v-if="description"
          class="text-sm text-muted"
        >
          {{ description }}
        </p>
      </div>
    </div>
    <div
      v-if="$slots.actions"
      class="flex shrink-0 items-center gap-2"
    >
      <slot name="actions" />
    </div>
  </div>
</template>
