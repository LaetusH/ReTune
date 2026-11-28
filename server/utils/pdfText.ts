import { layoutText } from '../../shared/utils/pdfTextLayout'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')

let pdfjs: Promise<Pdfjs> | undefined

/** Loads pdf.js (legacy Node build) once. Its worker runs on the main thread: no worker file to resolve. */
function loadPdfjs() {
  pdfjs ??= (async () => {
    // @ts-expect-error The worker module has no type declarations.
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs')
    ;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker
    return import('pdfjs-dist/legacy/build/pdf.mjs')
  })()
  return pdfjs
}

/** At most this many pages are read; later pages rarely change what a deck is about. */
export const PDF_TEXT_MAX_PAGES = 200

/** Text per page (whitespace collapsed, runs joined by `layoutText`), or null if the PDF cannot be read. */
export async function extractPdfText(data: Uint8Array): Promise<string[] | null> {
  const { getDocument, VerbosityLevel } = await loadPdfjs()
  // pdf.js takes ownership of the buffer: hand it a copy.
  const task = getDocument({ data: new Uint8Array(data), verbosity: VerbosityLevel.ERRORS })
  try {
    const doc = await task.promise
    const pages: string[] = []
    for (let i = 1; i <= Math.min(doc.numPages, PDF_TEXT_MAX_PAGES); i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      pages.push(layoutText(content.items.filter((item): item is TextItem => 'str' in item)).text)
      page.cleanup()
    }
    return pages
  }
  catch {
    return null
  }
  finally {
    await task.destroy()
  }
}
