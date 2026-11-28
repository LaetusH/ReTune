import { describe, expect, it } from 'vitest'
import { createRateLimiter } from '../../server/utils/rateLimit'

function clock(start = 1_000_000) {
  let t = start
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms
    },
  }
}

describe('createRateLimiter', () => {
  it('allows up to `limit` hits per window and reports retryAfter', () => {
    const c = clock()
    const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: c.now })
    expect(limiter.consume('a').ok).toBe(true)
    c.advance(10_000)
    expect(limiter.consume('a').ok).toBe(true)
    expect(limiter.consume('a').ok).toBe(true)
    const blocked = limiter.consume('a')
    expect(blocked).toEqual({ ok: false, retryAfterMs: 50_000 })
  })

  it('slides the window', () => {
    const c = clock()
    const limiter = createRateLimiter({ limit: 1, windowMs: 20_000, now: c.now })
    expect(limiter.consume('k').ok).toBe(true)
    c.advance(19_999)
    expect(limiter.consume('k')).toEqual({ ok: false, retryAfterMs: 1 })
    c.advance(1)
    expect(limiter.consume('k').ok).toBe(true)
  })

  it('keeps keys independent', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 })
    expect(limiter.consume('a').ok).toBe(true)
    expect(limiter.consume('b').ok).toBe(true)
    expect(limiter.consume('a').ok).toBe(false)
  })

  it('check does not count; hit counts (failure-only limiting)', () => {
    const c = clock()
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now })
    expect(limiter.check('x').ok).toBe(true)
    expect(limiter.check('x').ok).toBe(true)
    limiter.hit('x')
    limiter.hit('x')
    expect(limiter.check('x').ok).toBe(false)
    limiter.reset('x')
    expect(limiter.check('x').ok).toBe(true)
  })
})
