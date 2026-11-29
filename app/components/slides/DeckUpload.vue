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

/* Drag and drop onto the drop zone: the same as choosing the file. */
const dragging = ref(false)
function onDrop(event: DragEvent) {
  dragging.value = false
  const dropped = event.dataTransfer?.files?.[0]
  if (!dropped) return
  if (dropped.type !== 'application/pdf' && !dropped.name.toLowerCase().endsWith('.pdf')) {
    toast.add({ title: t('slides.dropPdfOnly'), color: 'warning', icon: 'i-lucide-file-x' })
    return
  }
  file.value = dropped
}

function clearFile() {
  file.value = null
  if (input.value) input.value.value = ''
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
    <input
      ref="input"
      type="file"
      accept="application/pdf,.pdf"
      class="sr-only"
      :aria-label="t('slides.file')"
      data-testid="deck-file"
      @change="onFileChange"
    >
    <button
      v-if="!file"
      type="button"
      class="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :class="dragging ? 'border-primary bg-primary/5' : 'border-accented hover:border-primary/60 hover:bg-elevated/50'"
      data-testid="deck-dropzone"
      @click="input?.click()"
      @dragenter.prevent="dragging = true"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <span class="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
        <UIcon
          name="i-lucide-file-up"
          class="size-5"
        />
      </span>
      <span class="text-sm font-medium text-highlighted">{{ t('slides.dropzone') }}</span>
      <span class="text-xs text-muted">{{ t('slides.dropzoneHint') }}</span>
    </button>

    <div
      v-else
      class="space-y-3 rounded-lg border border-default bg-elevated/40 p-3"
    >
      <div class="flex items-center gap-3">
        <UIcon
          name="i-lucide-file-text"
          class="size-5 shrink-0 text-primary"
        />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium">
            {{ file.name }}
          </p>
          <p class="text-xs text-muted">
            {{ t('slides.size', { size: $n(file.size / 1048576, 'decimal') }) }}
          </p>
        </div>
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-x"
          :disabled="uploading"
          :aria-label="t('slides.removeFile')"
          @click="clearFile"
        />
      </div>
      <div class="flex flex-col gap-2 sm:flex-row">
        <UInput
          v-model="title"
          :placeholder="t('slides.titleLabel')"
          :aria-label="t('slides.titleLabel')"
          maxlength="160"
          class="min-w-0 flex-1"
        />
        <UButton
          type="submit"
          icon="i-lucide-upload"
          :loading="uploading"
        >
          {{ t('slides.upload') }}
        </UButton>
      </div>
      <p
        v-if="uploading"
        class="text-sm text-muted"
        role="status"
      >
        {{ t('slides.analysing') }}
      </p>
    </div>
  </form>
</template>
