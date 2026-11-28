<script setup lang="ts">
import type { DeckInfo } from '#shared/types/domain'

const props = defineProps<{ courseId: string }>()
const emit = defineEmits<{ uploaded: [deck: DeckInfo] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const file = ref<File | null>(null)
const title = ref('')
const uploading = ref(false)
const input = useTemplateRef<HTMLInputElement>('input')

function onFileChange(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

async function upload() {
  if (!file.value) return
  uploading.value = true
  try {
    const form = new FormData()
    form.append('file', file.value)
    if (title.value.trim()) form.append('title', title.value.trim())
    const deck = await $fetch<DeckInfo>(`/api/courses/${props.courseId}/decks`, { method: 'POST', body: form })
    toast.add({ title: t('slides.uploaded', { title: deck.title }), color: 'success', icon: 'i-lucide-check' })
    file.value = null
    title.value = ''
    if (input.value) input.value.value = ''
    emit('uploaded', deck)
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
  <form
    class="space-y-3"
    data-testid="deck-upload"
    @submit.prevent="upload"
  >
    <UFormField :label="t('slides.file')">
      <input
        ref="input"
        type="file"
        accept="application/pdf,.pdf"
        class="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:font-medium file:text-primary"
        :aria-label="t('slides.file')"
        data-testid="deck-file"
        @change="onFileChange"
      >
    </UFormField>
    <UFormField :label="t('slides.titleLabel')">
      <UInput
        v-model="title"
        :placeholder="t('slides.titlePlaceholder')"
        maxlength="160"
        class="w-full"
      />
    </UFormField>
    <UButton
      type="submit"
      icon="i-lucide-upload"
      :disabled="!file"
      :loading="uploading"
    >
      {{ t('slides.upload') }}
    </UButton>
    <p
      v-if="uploading"
      class="text-sm text-muted"
      role="status"
    >
      {{ t('slides.analysing') }}
    </p>
  </form>
</template>
