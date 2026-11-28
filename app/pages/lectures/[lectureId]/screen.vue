<script setup lang="ts">
definePageMeta({ layout: 'bare', middleware: 'role', role: 'lecturer' })

const { t } = useI18n()
const route = useRoute()
const lectureId = computed(() => String(route.params.lectureId))

const { data: lecture } = await useLecture(lectureId)
useHead({ title: () => t('screen.title'), bodyAttrs: { class: 'bg-black' } })

const deck = computed(() => lecture.value?.deck ?? null)
const { doc } = usePdfDocument(() => (deck.value ? deckFileUrl(deck.value.id) : null))
const slides = useSlideControl(lectureId, {
  initial: () => lecture.value?.currentSlide ?? 0,
  pageCount: () => deck.value?.pageCount ?? 0,
})

// A clicker works whichever window has focus.
useSlideKeyboard({ next: slides.next, prev: slides.prev, first: slides.first, last: slides.last })

const root = useTemplateRef<HTMLElement>('root')
const fullscreen = useFullscreen(root)
const dismissed = ref(false)
const showOverlay = computed(() => !fullscreen.isFullscreen.value && !dismissed.value)

function goFullscreen() {
  dismissed.value = true
  fullscreen.enter()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'f' || event.key === 'F') {
    event.preventDefault()
    dismissed.value = true
    fullscreen.toggle()
  }
}

/* Hide the cursor after 2 s without mouse movement. */
const cursorHidden = ref(false)
let cursorTimer: ReturnType<typeof setTimeout> | null = null
function onMouseMove() {
  cursorHidden.value = false
  if (cursorTimer) clearTimeout(cursorTimer)
  cursorTimer = setTimeout(() => {
    cursorHidden.value = true
  }, 2000)
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  onMouseMove()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  if (cursorTimer) clearTimeout(cursorTimer)
})

const ended = computed(() => lecture.value?.status === 'ended')
</script>

<template>
  <div
    ref="root"
    class="relative h-dvh w-screen select-none overflow-hidden bg-black"
    :class="{ 'cursor-none': cursorHidden }"
    data-testid="screen"
    @mousemove="onMouseMove"
  >
    <SlidesPdfSlide
      v-if="deck && !ended"
      :doc="doc"
      :page-index="slides.index.value"
      dark
    />
    <div
      v-else
      class="flex size-full items-center justify-center text-2xl text-white/60"
    >
      {{ ended ? t('lecture.ended') : (lecture?.title || lecture?.course.title || t('common.appName')) }}
    </div>

    <button
      v-if="showOverlay"
      type="button"
      class="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-3 bg-black/60 text-white"
      data-testid="fullscreen-overlay"
      @click="goFullscreen"
    >
      <UIcon
        name="i-lucide-maximize"
        class="size-12"
      />
      <span class="text-2xl font-semibold">{{ t('screen.clickFullscreen') }}</span>
      <span class="text-sm text-white/70">{{ t('screen.hint') }}</span>
    </button>
  </div>
</template>
