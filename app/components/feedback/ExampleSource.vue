<script setup lang="ts">
import type { ExampleSource } from '#shared/types/domain'

const props = defineProps<{ source: ExampleSource }>()
const { t } = useI18n()
const href = computed(() => safeExternalUrl(props.source.url))
</script>

<template>
  <p
    class="text-sm"
    data-testid="example-source"
    :data-kind="source.kind"
  >
    <span class="font-medium">{{ t(`feedback.example.sourceKinds.${source.kind}`) }}:</span>&#32;<span v-if="source.slide !== null">{{ t('feedback.example.slideRef', { title: source.title, slide: source.slide }) }}</span>
    <a
      v-else-if="href"
      :href="href"
      target="_blank"
      rel="noopener noreferrer nofollow"
      referrerpolicy="no-referrer"
      class="break-words text-primary underline"
      :title="t('feedback.example.openSource')"
      data-testid="example-source-link"
    >{{ source.title }}</a>
    <span v-else>{{ source.title }}</span>
  </p>
</template>
