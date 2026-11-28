<script setup lang="ts">
const props = defineProps<{ url: string }>()

const { t } = useI18n()
const src = ref('')

watch(() => props.url, async (url) => {
  src.value = url ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await joinQrSvg(url))}` : ''
}, { immediate: true })
</script>

<template>
  <div
    class="aspect-square bg-white"
    data-testid="join-qr"
    :data-url="url"
  >
    <img
      v-if="src"
      :src="src"
      :alt="t('join.qrAlt')"
      class="block size-full"
      draggable="false"
    >
  </div>
</template>
