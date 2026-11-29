import { describe, expect, it } from 'vitest'
import { aggregate, FEEDBACK_WINDOW_MS } from '../../shared/utils/feedbackAggregate'
import type { FeedbackType } from '../../shared/types/domain'

const NOW = Date.parse('2026-01-01T12:00:00.000Z')
const at = (msAgo: number) => new Date(NOW - msAgo).toISOString()
const ev = (userId: string, type: FeedbackType, msAgo: number, answeredAt: string | null = null) =>
  ({ userId, type, createdAt: at(msAgo), answeredAt })

describe('aggregate', () => {
  it('returns zeros for no events', () => {
    expect(aggregate([], NOW)).toEqual({
      counts: { too_fast: 0, too_slow: 0, need_example: 0 },
      activeStudents: 0,
      enrolled: null,
      balance: 0,
      openQuestions: 0,
      examples: { recentRequests: 0, ai: 0, lecturer: 0, pending: 0, total: 0 },
    })
  })

  it('counts distinct students per signal', () => {
    const result = aggregate([
      ev('a', 'too_fast', 1000),
      ev('a', 'too_fast', 500),
      ev('b', 'too_fast', 100),
      ev('c', 'need_example', 100),
    ], NOW)
    expect(result.counts).toEqual({ too_fast: 2, too_slow: 0, need_example: 1 })
    expect(result.activeStudents).toBe(3)
  })

  it('applies the window edges (age < window counts, age >= window does not)', () => {
    const result = aggregate([
      ev('a', 'too_slow', FEEDBACK_WINDOW_MS - 1),
      ev('b', 'too_slow', FEEDBACK_WINDOW_MS),
      ev('c', 'too_slow', FEEDBACK_WINDOW_MS + 1),
    ], NOW)
    expect(result.counts.too_slow).toBe(1)
  })

  it('counts events slightly in the future (clock skew)', () => {
    expect(aggregate([ev('a', 'too_fast', -2000)], NOW).counts.too_fast).toBe(1)
  })

  it('supports a custom window', () => {
    const events = [ev('a', 'too_fast', 30_000), ev('b', 'too_fast', 5_000)]
    expect(aggregate(events, NOW, 10_000).counts.too_fast).toBe(1)
  })

  it('mixes types: one student can count for several signals', () => {
    const result = aggregate([
      ev('a', 'too_fast', 100),
      ev('a', 'need_example', 100),
      ev('b', 'too_slow', 100),
      ev('c', 'question', 100),
    ], NOW, FEEDBACK_WINDOW_MS, 10)
    expect(result.counts).toEqual({ too_fast: 1, too_slow: 1, need_example: 1 })
    expect(result.activeStudents).toBe(3)
    expect(result.enrolled).toBe(10)
  })

  it('computes the pace balance', () => {
    const fast = [ev('a', 'too_fast', 1), ev('b', 'too_fast', 1), ev('c', 'too_fast', 1)]
    expect(aggregate(fast, NOW).balance).toBe(1)
    expect(aggregate([...fast, ev('d', 'too_slow', 1)], NOW).balance).toBe(0.5)
    expect(aggregate([ev('d', 'too_slow', 1)], NOW).balance).toBe(-1)
  })

  it('counts open questions regardless of the window', () => {
    const result = aggregate([
      ev('a', 'question', 10 * FEEDBACK_WINDOW_MS),
      ev('b', 'question', 100, at(50)),
      ev('c', 'question', 100),
    ], NOW)
    expect(result.openQuestions).toBe(2)
  })

  it('counts example requests passed on to the lecturer as open until answered', () => {
    const example = (status: 'pending' | 'ready' | 'escalated') => ({ status, text: null, source: null })
    const result = aggregate([
      { ...ev('a', 'need_example', 100), example: example('escalated') },
      { ...ev('b', 'need_example', 100, at(50)), example: example('escalated') },
      { ...ev('c', 'need_example', 100), example: example('ready') },
      { ...ev('d', 'need_example', 100), example: example('pending') },
      ev('e', 'need_example', 100),
    ], NOW)
    expect(result.openQuestions).toBe(1)
    // The signal itself still counts once per student.
    expect(result.counts.need_example).toBe(5)
  })

  it('counts open example requests on the same slide once', () => {
    const escalated = { status: 'escalated' as const, text: null, source: null }
    const result = aggregate([
      { ...ev('a', 'need_example', 100), example: escalated, slideIndex: 2 },
      { ...ev('b', 'need_example', 100), example: escalated, slideIndex: 2 },
      { ...ev('c', 'need_example', 100), example: escalated, slideIndex: 3 },
    ], NOW)
    expect(result.openQuestions).toBe(2)
  })

  it('summarises recent example requests by the latest one per student, and counts the lecture total', () => {
    const example = (status: 'pending' | 'ready' | 'escalated', lecturerRequestedAt: string | null = null) =>
      ({ status, text: null, title: null, concept: null, source: null, reason: null, lecturerRequestedAt })
    const result = aggregate([
      // a: AI example, then asked the lecturer for another one.
      { ...ev('a', 'need_example', 90_000), example: example('ready') },
      { ...ev('a', 'need_example', 10_000), example: example('ready', at(5_000)) },
      { ...ev('b', 'need_example', 100), example: example('ready') },
      { ...ev('c', 'need_example', 100), example: example('pending') },
      { ...ev('d', 'need_example', 100), example: example('escalated') },
      // Answered by the lecturer: no longer waiting.
      { ...ev('e', 'need_example', 100, at(50)), example: example('escalated') },
      // Outside the window: only in the total.
      { ...ev('f', 'need_example', FEEDBACK_WINDOW_MS + 1), example: example('ready') },
    ], NOW)
    expect(result.examples).toEqual({ recentRequests: 6, ai: 1, lecturer: 2, pending: 1, total: 7 })
    expect(result.counts.need_example).toBe(5)
    // Asked for after the AI example: open for the lecturer like a passed-on one (same slide: once).
    expect(result.openQuestions).toBe(1)
  })
})
