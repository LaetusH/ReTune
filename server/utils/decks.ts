import type { H3Event } from 'h3'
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

/** Room for multipart boundaries and the title field on top of the file itself. */
const MULTIPART_OVERHEAD = 64 * 1024

/** Reads and checks a multipart PDF upload (field `file`, optional `title`): size, PDF magic, page count. */
export async function readPdfUpload(event: H3Event) {
  const { maxUploadBytes } = serverConfig()
  // Reject early from the header, before reading the body.
  const declared = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (declared > maxUploadBytes + MULTIPART_OVERHEAD) {
    throw apiError(413, 'file_too_large', `Upload exceeds ${maxUploadBytes} bytes`)
  }

  const parts = await readMultipartFormData(event)
  const file = parts?.find(p => p.name === 'file' && p.filename !== undefined)
  if (!file) throw apiError(400, 'invalid_file', 'Missing file field')
  // Check again on the actual buffer.
  if (file.data.length > maxUploadBytes) throw apiError(413, 'file_too_large', `Upload exceeds ${maxUploadBytes} bytes`)

  const pageCount = await pdfPageCount(file.data)
  if (pageCount === null) throw apiError(400, 'invalid_file', 'Not a valid PDF')

  const title = parts?.find(p => p.name === 'title' && p.filename === undefined)?.data.toString('utf8')
  return { data: file.data, filename: file.filename, title, pageCount }
}
