<script setup lang="ts">
const props = withDefaults(defineProps<{ code: string, size?: 'md' | 'lg', label?: boolean, block?: boolean }>(), { size: 'md', label: false, block: false })

const { t } = useI18n()
const apiError = useApiError()
const joinLink = useJoinLink(() => props.code)

async function download(format: 'png' | 'svg') {
  try {
    await downloadJoinQr(joinLink.url.value, `retune-join-${props.code}`, format)
  }
  catch (e) {
    apiError.notify(e)
  }
}
</script>

<template>
  <UPopover>
    <UButton
      icon="i-lucide-qr-code"
      :color="joinLink.localOnly.value ? 'warning' : 'neutral'"
      variant="outline"
      :size="size"
      :block="block"
      :aria-label="t('join.qrCode')"
      :title="t('join.qrCode')"
      data-testid="join-qr-button"
    >
      <template v-if="label">
        {{ t('join.showQr') }}
      </template>
    </UButton>
    <template #content>
      <div
        class="w-72 space-y-3 p-4"
        data-testid="join-qr-panel"
      >
        <CourseJoinQrCode
          :url="joinLink.url.value"
          class="w-full rounded-md"
        />
        <p class="break-all text-center font-mono text-xs text-muted">
          {{ joinLink.url.value }}
        </p>
        <UAlert
          v-if="joinLink.localOnly.value"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :description="t('join.qrLocalhostWarning')"
          data-testid="qr-localhost-warning"
        />
        <div class="grid grid-cols-2 gap-2">
          <UButton
            icon="i-lucide-download"
            color="neutral"
            variant="outline"
            block
            data-testid="download-qr-png"
            @click="download('png')"
          >
            {{ t('join.downloadPng') }}
          </UButton>
          <UButton
            icon="i-lucide-download"
            color="neutral"
            variant="outline"
            block
            data-testid="download-qr-svg"
            @click="download('svg')"
          >
            {{ t('join.downloadSvg') }}
          </UButton>
        </div>
      </div>
    </template>
  </UPopover>
</template>
