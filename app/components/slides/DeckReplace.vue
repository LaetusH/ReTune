<script setup lang="ts">
import type { DeckInfo } from '#shared/types/domain'

const props = withDefaults(defineProps<{
  deck: DeckInfo
  /** Icon-only button (deck row) instead of a labelled one. */
  compact?: boolean
}>(), { compact: false })
const emit = defineEmits<{ replaced: [deck: DeckInfo] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const input = useTemplateRef<HTMLInputElement>('input')
const uploading = ref(false)

async function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  uploading.value = true
  try {
    const form = new FormData()
    form.append('file', file)
    const deck = await $fetch<DeckInfo>(`/api/decks/${props.deck.id}/file`, { method: 'PUT', body: form })
    toast.add({ title: t('slides.proofread.replaced', { title: deck.title }), color: 'success', icon: 'i-lucide-check' })
    emit('replaced', deck)
  }
  catch (error) {
    apiError.notify(error)
  }
  finally {
    uploading.value = false
  }
}
</script>

<template>
  <span>
    <input
      ref="input"
      type="file"
      accept="application/pdf,.pdf"
      class="hidden"
      data-testid="deck-replace-file"
      @change="onFileChange"
    >
    <UTooltip
      :text="t('slides.proofread.replace')"
      :disabled="!compact"
    >
      <UButton
        size="sm"
        :color="compact ? 'neutral' : 'primary'"
        :variant="compact ? 'ghost' : 'soft'"
        icon="i-lucide-file-up"
        :loading="uploading"
        :aria-label="t('slides.proofread.replace')"
        data-testid="deck-replace"
        @click="input?.click()"
      >
        <template v-if="!compact">
          {{ t('slides.proofread.replace') }}
        </template>
      </UButton>
    </UTooltip>
  </span>
</template>
