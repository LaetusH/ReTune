import QRCode from 'qrcode'

// Medium error correction keeps the code coarse enough to scan from the back of a room.
const options = { errorCorrectionLevel: 'M', margin: 2, color: { dark: '#000000', light: '#ffffff' } } as const

/** The QR code for `text` as an SVG string that scales to its container. */
export function joinQrSvg(text: string) {
  return QRCode.toString(text, { ...options, type: 'svg' })
}

/** Saves the QR code for `text` as `<name>.png` (1024 px, for slides and print) or `<name>.svg`. */
export async function downloadJoinQr(text: string, name: string, format: 'png' | 'svg') {
  const href = format === 'png'
    ? await QRCode.toDataURL(text, { ...options, width: 1024 })
    : URL.createObjectURL(new Blob([await joinQrSvg(text)], { type: 'image/svg+xml' }))
  const link = document.createElement('a')
  link.href = href
  link.download = `${name}.${format}`
  document.body.append(link)
  link.click()
  link.remove()
  if (format === 'svg') setTimeout(() => URL.revokeObjectURL(href), 0)
}
