import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'

/**
 * Builds an N-page 16:9 PDF with a large page number on each page (no binary fixtures in git).
 * `texts[i]` is drawn as a heading on page i + 1.
 */
export async function makePdf(pages: number, options: { texts?: string[] } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const width = 960
  const height = 540
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([width, height])
    page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(1, 1, 1) })
    const label = String(i)
    const size = 280
    const textWidth = font.widthOfTextAtSize(label, size)
    page.drawText(label, { x: (width - textWidth) / 2, y: (height - size * 0.7) / 2, size, font, color: rgb(0.2, 0.2, 0.6) })
    page.drawText(`Slide ${i} of ${pages}`, { x: 24, y: 24, size: 20, font, color: rgb(0.4, 0.4, 0.4) })
    const heading = options.texts?.[i - 1]
    if (heading) page.drawText(heading, { x: 24, y: height - 56, size: 28, font, color: rgb(0, 0, 0) })
  }
  return doc.save()
}
