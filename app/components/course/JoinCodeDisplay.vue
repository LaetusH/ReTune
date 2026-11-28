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
    class="space-y-3"
    data-testid="join-code"
  >
    <p class="text-sm font-medium text-muted">
      {{ t('course.joinCodeLabel') }}
    </p>
    <p
      class="font-mono text-5xl font-bold tracking-[0.3em]"
      data-testid="join-code-value"
    >
      {{ code }}
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <UInput
        :model-value="link"
        readonly
        class="min-w-0 flex-1"
        :aria-label="t('course.joinLink')"
      />
      <UButton
        icon="i-lucide-copy"
        color="neutral"
        variant="outline"
        @click="copy"
      >
        {{ t('common.copy') }}
      </UButton>
      <CourseJoinQrPopover
        :code="code"
        label
      />
    </div>
  </div>
</template>
