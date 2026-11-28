import type { PDFDocumentProxy } from 'pdfjs-dist'

const cache = new Map<string, Promise<PDFDocumentProxy>>()
let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null

/** Loads pdfjs-dist once, on the client only, with its worker from the build output. */
function loadPdfjs() {
  pdfjsPromise ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    return pdfjs
  })
  return pdfjsPromise
}

/** Loads a PDF once per URL (cached for the tab's lifetime). */
export function loadPdf(url: string) {
  let promise = cache.get(url)
  if (!promise) {
    promise = loadPdfjs().then(pdfjs => pdfjs.getDocument({ url, withCredentials: true }).promise)
    promise.catch(() => cache.delete(url))
    cache.set(url, promise)
  }
  return promise
}

/** Reactive wrapper around `loadPdf` for a (possibly changing / null) URL. */
export function usePdfDocument(url: MaybeRefOrGetter<string | null | undefined>) {
  const doc = shallowRef<PDFDocumentProxy | null>(null)
  const loading = ref(false)
  const error = ref<unknown>(null)

  if (import.meta.client) {
    watch(() => toValue(url), async (value) => {
      doc.value = null
      error.value = null
      if (!value) return
      loading.value = true
      try {
        const loaded = await loadPdf(value)
        if (toValue(url) === value) doc.value = loaded
      }
      catch (e) {
        if (toValue(url) === value) error.value = e
      }
      finally {
        if (toValue(url) === value) loading.value = false
      }
    }, { immediate: true })
  }

  return { doc, loading, error }
}

/** The revision makes a replaced file a new URL, so neither the HTTP cache nor `loadPdf` serve the old one. */
export function deckFileUrl(deck: { id: string, revision: number }) {
  return `/api/decks/${deck.id}/file?v=${deck.revision}`
}
