<script setup lang="ts">
import type { PDFDocumentProxy } from 'pdfjs-dist'

/**
 * Student: which slide a question / "Need an example" refers to. `null` = the current slide
 * (follows the presenter); a number = an earlier slide, shown as a preview so it can be recognised.
 */
const model = defineModel<number | null>({ default: null })

const props = defineProps<{
  /** 0-based slide the presenter currently shows. */
  currentSlide: number
  /** The deck's PDF, for the preview of an earlier slide (null while loading). */
  doc?: PDFDocumentProxy | null
  disabled?: boolean
}>()

const { t } = useI18n()

/** The slide that is meant, 0-based. */
const selected = computed(() => model.value ?? props.currentSlide)
const isEarlier = computed(() => model.value !== null && model.value < props.currentSlide)

function select(index: number) {
  const clamped = Math.min(Math.max(index, 0), props.currentSlide)
  model.value = clamped >= props.currentSlide ? null : clamped
}

// The presenter went back past the chosen slide: it is no longer "earlier", so follow the current one.
watch(() => props.currentSlide, (current) => {
  if (model.value !== null && model.value >= current) model.value = null
})
</script>

<template>
  <div
    class="space-y-3"
    data-testid="slide-picker"
  >
    <!-- Arrows that lead nowhere are hidden with `invisible`, so they keep their space and nothing moves. -->
    <div class="flex items-center gap-2">
      <span class="text-sm text-muted">{{ t('feedback.slidePicker.label') }}</span>
      <UButton
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="outline"
        size="sm"
        :aria-label="t('feedback.slidePicker.earlier')"
        :disabled="disabled"
        :class="{ invisible: selected <= 0 }"
        data-testid="slide-picker-earlier"
        @click="select(selected - 1)"
      />
      <span
        class="min-w-0 flex-1 text-center text-sm font-medium"
        data-testid="slide-picker-value"
      >
        {{ isEarlier
          ? t('feedback.slidePicker.earlierSlide', { n: selected + 1 })
          : t('feedback.slidePicker.current', { n: currentSlide + 1 }) }}
      </span>
      <UButton
        icon="i-lucide-chevron-right"
        color="neutral"
        variant="outline"
        size="sm"
        :aria-label="t('feedback.slidePicker.later')"
        :disabled="disabled"
        :class="{ invisible: !isEarlier }"
        data-testid="slide-picker-later"
        @click="select(selected + 1)"
      />
    </div>
    <div
      v-if="isEarlier"
      class="space-y-2"
    >
      <div class="aspect-video w-full overflow-hidden rounded-md border border-default bg-elevated">
        <SlidesPdfSlide
          :doc="doc ?? null"
          :page-index="selected"
        />
      </div>
      <UButton
        icon="i-lucide-undo-2"
        variant="link"
        size="sm"
        class="px-0"
        data-testid="slide-picker-reset"
        @click="model = null"
      >
        {{ t('feedback.slidePicker.backToCurrent') }}
      </UButton>
    </div>
  </div>
</template>
