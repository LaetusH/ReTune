<script setup lang="ts">
/** Page title block: optional back link above, badges next to the title, actions on the right. */
defineProps<{
  title: string
  description?: string
  /** Link shown above the title (e.g. back to the dashboard). */
  back?: { to: string, label: string }
}>()
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0 space-y-1">
      <NuxtLink
        v-if="back"
        :to="back.to"
        class="inline-flex items-center gap-1 rounded text-sm font-medium text-muted transition-colors hover:text-default focus-visible:outline-2 focus-visible:outline-primary"
      >
        <UIcon
          name="i-lucide-arrow-left"
          class="size-4"
        />
        {{ back.label }}
      </NuxtLink>
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
          {{ title }}
        </h1>
        <slot name="badge" />
      </div>
      <p
        v-if="description || $slots.description"
        class="text-muted"
      >
        <slot name="description">
          {{ description }}
        </slot>
      </p>
    </div>
    <div
      v-if="$slots.actions"
      class="flex flex-wrap items-center gap-2"
    >
      <slot name="actions" />
    </div>
  </div>
</template>
