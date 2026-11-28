<script setup lang="ts">
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'

const props = withDefaults(defineProps<{
  doc: PDFDocumentProxy | null
  /** 0-based page index. Out of range shows the "End of presentation" placeholder. */
  pageIndex: number
  fit?: 'contain'
  /** Dark placeholder styling (beamer). */
  dark?: boolean
}>(), { fit: 'contain', dark: false })

const { t } = useI18n()
const container = useTemplateRef<HTMLDivElement>('container')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const size = reactive({ width: 0, height: 0 })
/** 1-based page currently drawn on the canvas (exposed as `data-rendered` for tests). */
const renderedPage = ref<number | null>(null)

const inRange = computed(() => !!props.doc && props.pageIndex >= 0 && props.pageIndex < props.doc.numPages)

let task: RenderTask | null = null
let generation = 0

async function render() {
  const doc = props.doc
  const el = canvas.value
  if (!doc || !el || !inRange.value || !size.width || !size.height) return
  const current = ++generation
  const pageNumber = props.pageIndex + 1
  task?.cancel()
  task = null

  const page = await doc.getPage(pageNumber)
  if (current !== generation) return

  // Fit the page into the container ("contain").
  const base = page.getViewport({ scale: 1 })
  const scale = Math.min(size.width / base.width, size.height / base.height)
  const dpr = window.devicePixelRatio || 1
  const viewport = page.getViewport({ scale: scale * dpr })

  // Render into an offscreen canvas and copy, so the visible slide never flashes blank.
  const offscreen = document.createElement('canvas')
  offscreen.width = Math.floor(viewport.width)
  offscreen.height = Math.floor(viewport.height)
  task = page.render({ canvas: offscreen, viewport })
  try {
    await task.promise
  }
  catch (error) {
    if ((error as { name?: string }).name === 'RenderingCancelledException') return
    throw error
  }
  if (current !== generation) return
  el.width = offscreen.width
  el.height = offscreen.height
  el.style.width = `${Math.floor(viewport.width / dpr)}px`
  el.style.height = `${Math.floor(viewport.height / dpr)}px`
  el.getContext('2d')?.drawImage(offscreen, 0, 0)
  renderedPage.value = pageNumber
}

function measure(el: Element) {
  const rect = el.getBoundingClientRect()
  size.width = rect.width
  size.height = rect.height
}

const observer = new ResizeObserver(([entry]) => {
  if (entry) measure(entry.target)
})

// Watch the ref instead of reading it in onMounted: in a `.client.vue` component
// on a direct page load the element can attach after this component's mount hook.
watch(container, (el, previous) => {
  if (previous) observer.unobserve(previous)
  if (el) {
    observer.observe(el)
    measure(el)
  }
}, { immediate: true, flush: 'post' })

onBeforeUnmount(() => {
  observer.disconnect()
  generation++
  task?.cancel()
})

watch(() => [props.doc, props.pageIndex, size.width, size.height] as const, () => {
  render().catch(error => console.error('[PdfSlide] render failed', error))
})
</script>

<template>
  <div
    ref="container"
    class="relative flex size-full items-center justify-center overflow-hidden"
    data-testid="pdf-slide"
    :data-page="inRange ? pageIndex + 1 : 'end'"
    :data-rendered="renderedPage ?? undefined"
  >
    <canvas
      v-show="inRange"
      ref="canvas"
      class="max-h-full max-w-full shadow"
      :aria-label="t('slides.slideAlt', { n: pageIndex + 1 })"
      role="img"
    />
    <div
      v-if="!inRange"
      class="text-center text-lg"
      :class="dark ? 'text-white/50' : 'text-muted'"
    >
      {{ doc ? t('slides.endOfPresentation') : t('common.loading') }}
    </div>
  </div>
</template>
