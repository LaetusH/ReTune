import { describe, expect, it } from 'vitest'
import type { LayoutTextItem } from '../../shared/utils/pdfTextLayout'
import { excerptRanges, findExcerpt, layoutText } from '../../shared/utils/pdfTextLayout'

/** A run at (x, y) with 10pt font, 5pt per character. */
const run = (str: string, x: number, y: number, hasEOL = false): LayoutTextItem => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width: str.length * 5,
  height: 10,
  hasEOL,
})

describe('layoutText', () => {
  it('joins touching runs without a space and separates gaps and lines', () => {
    const items = [run('Recur', 0, 100), run('sion', 25, 100), run('trees', 60, 100), run('Next', 0, 80)]
    expect(layoutText(items).text).toBe('Recursion trees Next')
  })

  it('collapses whitespace, honours end-of-line markers and skips empty runs', () => {
    const items = [run('  a   b ', 0, 100), run('', 40, 100, true), run('c', 41, 100)]
    expect(layoutText(items).text).toBe('a b c')
  })

  it('maps every character back to its run', () => {
    const layout = layoutText([run('ab', 0, 0), run('cd', 50, 0)])
    expect(layout.text).toBe('ab cd')
    expect(layout.itemOf).toEqual([0, 0, -1, 1, 1])
    expect(layout.offsetOf).toEqual([0, 1, -1, 0, 1])
  })
})

describe('findExcerpt', () => {
  it('matches exactly first, then ignoring case and extra whitespace', () => {
    expect(findExcerpt('The Tree is teh root', 'teh')).toBe(12)
    expect(findExcerpt('The Tree', 'the  tree')).toBe(0)
    expect(findExcerpt('The Tree', 'forest')).toBe(-1)
    expect(findExcerpt('The Tree', ' ')).toBe(-1)
  })
})

describe('excerptRanges', () => {
  it('returns the covered part of each run as fractions', () => {
    const items = [run('Hello teh', 0, 0), run('world', 100, 0)]
    expect(excerptRanges(items, 'teh')).toEqual([{ item: 0, from: 6 / 9, to: 1 }])
    expect(excerptRanges(items, 'teh world')).toEqual([{ item: 0, from: 6 / 9, to: 1 }, { item: 1, from: 0, to: 1 }])
    expect(excerptRanges(items, 'missing')).toEqual([])
  })
})
