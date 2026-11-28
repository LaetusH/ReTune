import { PDFDocument } from 'pdf-lib'

const PDF_MAGIC = '%PDF-'
export const DECK_TITLE_MAX = 160

export function hasPdfMagic(data: Uint8Array) {
  if (data.length < PDF_MAGIC.length) return false
  for (let i = 0; i < PDF_MAGIC.length; i++) {
    if (data[i] !== PDF_MAGIC.charCodeAt(i)) return false
  }
  return true
}

/** Parses the PDF with pdf-lib; returns the page count or null if it is not a usable PDF. */
export async function pdfPageCount(data: Uint8Array): Promise<number | null> {
  if (!hasPdfMagic(data)) return null
  try {
    const doc = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false })
    const count = doc.getPageCount()
    return count > 0 ? count : null
  }
  catch {
    return null
  }
}

/** Title from the form field, else the file name without `.pdf`. */
export function deckTitle(title: string | undefined, filename: string | undefined) {
  const fromForm = title?.trim()
  const fromFile = filename?.replace(/\.pdf$/i, '').trim()
  return (fromForm || fromFile || 'Slides').slice(0, DECK_TITLE_MAX)
}
