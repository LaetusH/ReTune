<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** 0-based. */
  index: number
  pageCount: number
  /** Bind presenter/clicker keys on the window. */
  keyboard?: boolean
}>(), { keyboard: true })

const emit = defineEmits<{
  next: []
  prev: []
  go: [index: number]
}>()

const { t } = useI18n()
const jump = ref<number | undefined>(undefined)

useSlideKeyboard({
  next: () => emit('next'),
  prev: () => emit('prev'),
  first: () => emit('go', 0),
  last: () => emit('go', props.pageCount - 1),
}, () => props.keyboard)

function onJump() {
  if (jump.value === undefined || Number.isNaN(jump.value)) return
  emit('go', jump.value - 1)
  jump.value = undefined
}
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-3"
    data-testid="slide-controls"
  >
    <UButton
      icon="i-lucide-chevron-left"
      size="lg"
      color="neutral"
      variant="outline"
      :disabled="index <= 0"
      :aria-label="t('slides.prev')"
      @click="emit('prev')"
    />
    <span
      class="min-w-20 text-center font-mono text-lg tabular-nums"
      data-testid="slide-counter"
    >{{ t('slides.counter', { current: Math.min(index + 1, pageCount), total: pageCount }) }}</span>
    <UButton
      icon="i-lucide-chevron-right"
      size="lg"
      color="neutral"
      variant="outline"
      :disabled="index >= pageCount - 1"
      :aria-label="t('slides.next')"
      @click="emit('next')"
    />
    <form
      class="flex items-center gap-2"
      @submit.prevent="onJump"
    >
      <UInputNumber
        v-model="jump"
        :min="1"
        :max="pageCount"
        :placeholder="t('slides.jumpPlaceholder')"
        :aria-label="t('slides.jump')"
        class="w-28"
      />
      <UButton
        type="submit"
        color="neutral"
        variant="soft"
      >
        {{ t('slides.go') }}
      </UButton>
    </form>
  </div>
</template>
