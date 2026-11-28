/** The fields of a pdf.js `TextItem` the layout needs (kept minimal so server and client share it). */
export interface LayoutTextItem {
  str: string
  /** [a, b, c, d, e, f]: e/f are the baseline origin in PDF units. */
  transform: number[]
  width: number
  height: number
  hasEOL?: boolean
}

export interface TextLayout {
  /** Page text, whitespace collapsed to single spaces and trimmed. */
  text: string
  /** Per character of `text`: index of the item it came from, -1 for inserted separators. */
  itemOf: number[]
  /** Per character of `text`: offset within that item's `str` (-1 for separators). */
  offsetOf: number[]
}

/** Gap (relative to the font height) between two runs on one line above which a space is inserted. */
const WORD_GAP = 0.15

function fontHeight(item: LayoutTextItem) {
  return item.height || Math.hypot(item.transform[2] ?? 0, item.transform[3] ?? 0) || 1
}

/**
 * Joins pdf.js text items into page text. Runs on the same line are joined without a space unless
 * there is a visible gap, so words split into several runs (kerning, LaTeX) stay whole.
 */
export function layoutText(items: readonly LayoutTextItem[]): TextLayout {
  const chars: string[] = []
  const itemOf: number[] = []
  const offsetOf: number[] = []
  const push = (char: string, item: number, offset: number) => {
    const space = /\s/.test(char)
    if (space && (!chars.length || chars.at(-1) === ' ')) return
    chars.push(space ? ' ' : char)
    itemOf.push(item)
    offsetOf.push(offset)
  }

  let prev: { end: number, y: number, h: number, eol: boolean } | null = null
  items.forEach((item, index) => {
    const x = item.transform[4] ?? 0
    const y = item.transform[5] ?? 0
    const h = fontHeight(item)
    if (prev && item.str) {
      const sameLine = Math.abs(y - prev.y) < Math.max(h, prev.h) * 0.5
      if (!sameLine || prev.eol || x - prev.end > WORD_GAP * Math.max(h, prev.h)) push(' ', -1, -1)
    }
    for (let i = 0; i < item.str.length; i++) push(item.str[i]!, index, i)
    if (item.str) prev = { end: x + item.width, y, h, eol: !!item.hasEOL }
    else if (item.hasEOL && prev) prev.eol = true
  })

  while (chars.at(-1) === ' ') {
    chars.pop()
    itemOf.pop()
    offsetOf.pop()
  }
  return { text: chars.join(''), itemOf, offsetOf }
}

export function normaliseSpace(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

/** Index of `excerpt` in `text` (exact, then case-insensitive), or -1. */
export function findExcerpt(text: string, excerpt: string) {
  const needle = normaliseSpace(excerpt)
  if (!needle) return -1
  const exact = text.indexOf(needle)
  return exact >= 0 ? exact : text.toLowerCase().indexOf(needle.toLowerCase())
}

/** A highlighted part of one item, as fractions of the item's `str` (0..1). */
export interface ItemRange {
  item: number
  from: number
  to: number
}

/** The item parts covered by the first match of `excerpt`, for highlighting on the slide. */
export function excerptRanges(items: readonly LayoutTextItem[], excerpt: string): ItemRange[] {
  const layout = layoutText(items)
  const start = findExcerpt(layout.text, excerpt)
  if (start < 0) return []
  const end = start + normaliseSpace(excerpt).length
  const byItem = new Map<number, { min: number, max: number }>()
  for (let i = start; i < end; i++) {
    const item = layout.itemOf[i]!
    if (item < 0) continue
    const offset = layout.offsetOf[i]!
    const range = byItem.get(item)
    if (range) range.max = Math.max(range.max, offset)
    else byItem.set(item, { min: offset, max: offset })
  }
  return [...byItem].map(([item, { min, max }]) => {
    const length = items[item]!.str.length || 1
    return { item, from: min / length, to: (max + 1) / length }
  })
}
