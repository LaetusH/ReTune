<script setup lang="ts">
const props = defineProps<{ code: string }>()

const { t } = useI18n()
const toast = useToast()
const { url: link } = useJoinLink(() => props.code)

async function copy() {
  try {
    await navigator.clipboard.writeText(link.value)
    toast.add({ title: t('common.copied'), color: 'success', icon: 'i-lucide-check' })
  }
  catch {
    toast.add({ title: t('course.copyFailed'), color: 'error' })
  }
}
</script>

<template>
  <div
    class="space-y-4"
    data-testid="join-code"
  >
    <div class="rounded-lg bg-elevated/60 px-4 py-3 text-center">
      <p class="text-xs font-medium tracking-wide text-muted uppercase">
        {{ t('course.joinCodeLabel') }}
      </p>
      <p
        class="font-mono text-4xl font-bold tracking-[0.25em] text-highlighted sm:text-5xl"
        data-testid="join-code-value"
      >
        {{ code }}
      </p>
    </div>
    <UFieldGroup class="w-full">
      <UInput
        :model-value="link"
        readonly
        class="min-w-0 flex-1"
        :ui="{ base: 'font-mono text-xs' }"
        :aria-label="t('course.joinLink')"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <UButton
        icon="i-lucide-copy"
        color="neutral"
        variant="outline"
        @click="copy"
      >
        {{ t('common.copy') }}
      </UButton>
    </UFieldGroup>
    <CourseJoinQrPopover
      :code="code"
      label
      block
    />
  </div>
</template>
