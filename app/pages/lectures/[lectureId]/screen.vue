<script setup lang="ts">
definePageMeta({ layout: 'bare', middleware: 'role', role: 'lecturer' })

const { t } = useI18n()
const route = useRoute()
const lectureId = computed(() => String(route.params.lectureId))

const { data: lecture } = await useLecture(lectureId)
useHead({ title: () => t('screen.title'), bodyAttrs: { class: 'bg-black' } })

const deck = computed(() => lecture.value?.deck ?? null)
const { doc } = usePdfDocument(() => (deck.value ? deckFileUrl(deck.value) : null))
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

// The presenter tells this window to go fullscreen on the lecturer's first key press or click there.
usePresentationScreenReporter(lectureId, { isFullscreen: fullscreen.isFullscreen, enterFullscreen: () => fullscreen.enter() })
/** Opened from the presenter: going fullscreen can also start from there. */
const hasPresenter = ref(false)
onMounted(() => {
  hasPresenter.value = !!window.opener
})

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

/* ---------- Join code, toggled from the presenter ---------- */
const joinCode = useJoinCodeOverlay(lectureId, 'screen')
const code = computed(() => lecture.value?.course.joinCode ?? null)
const joinLink = useJoinLink(code)
const showJoinCode = computed(() => joinCode.visible.value && !!code.value && !ended.value)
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

    <div
      v-if="showJoinCode"
      class="absolute right-[3vw] top-[3vh] flex max-h-[94vh] max-w-[45vw] flex-col items-center gap-[1vh] rounded-2xl bg-white px-[3vw] py-[3vh] text-center text-neutral-900 shadow-2xl"
      data-testid="screen-join-code"
    >
      <p class="text-[2.2vw] font-semibold">
        {{ t('screen.joinPrompt') }}
      </p>
      <CourseJoinQrCode
        :url="joinLink.url.value"
        class="w-[min(24vw,42vh)]"
      />
      <p class="text-[1.4vw] text-neutral-500">
        {{ t('screen.scanHint') }}
      </p>
      <p class="break-all font-mono text-[1.6vw]">
        {{ joinLink.display.value }}
      </p>
      <p class="text-[1.4vw] text-neutral-500">
        {{ t('screen.joinCodeHint') }}
      </p>
      <p class="font-mono text-[5vw] font-bold leading-none tracking-[0.2em]">
        {{ code }}
      </p>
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
      <span
        v-if="hasPresenter"
        class="text-base text-white/80"
      >{{ t('screen.presenterHint') }}</span>
      <span class="text-sm text-white/70">{{ t('screen.hint') }}</span>
    </button>
  </div>
</template>
