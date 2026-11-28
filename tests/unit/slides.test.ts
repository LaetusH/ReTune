import { describe, expect, it } from 'vitest'
import { clampSlide, slideLabel } from '../../shared/utils/slides'

describe('clampSlide', () => {
  it('keeps valid indices', () => {
    expect(clampSlide(0, 10)).toBe(0)
    expect(clampSlide(9, 10)).toBe(9)
    expect(clampSlide(4, 10)).toBe(4)
  })

  it('clamps below and above the range', () => {
    expect(clampSlide(-1, 10)).toBe(0)
    expect(clampSlide(10, 10)).toBe(9)
    expect(clampSlide(9999, 3)).toBe(2)
  })

  it('returns 0 without pages or for non-finite input', () => {
    expect(clampSlide(5, 0)).toBe(0)
    expect(clampSlide(Number.NaN, 10)).toBe(0)
    expect(clampSlide(Number.POSITIVE_INFINITY, 10)).toBe(0)
  })

  it('truncates fractions', () => {
    expect(clampSlide(2.7, 10)).toBe(2)
  })
})

describe('slideLabel', () => {
  it('is 1-based', () => {
    expect(slideLabel(2, 24)).toEqual({ current: 3, total: 24 })
  })
})
