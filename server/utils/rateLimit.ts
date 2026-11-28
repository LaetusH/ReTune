export interface RateLimiterOptions {
  /** Max hits per key inside the window. */
  limit: number
  windowMs: number
  /** Injectable clock for tests. */
  now?: () => number
}

export interface RateLimitResult {
  ok: boolean
  /** Milliseconds until the next hit would be allowed (0 when ok). */
  retryAfterMs: number
}

/**
 * Generic in-memory sliding-window rate limiter. Single instance only.
 * Use `consume` to count-and-check in one step (cooldowns), or `check` + `hit`
 * to only count failures (PIN attempts).
 */
export function createRateLimiter({ limit, windowMs, now = Date.now }: RateLimiterOptions) {
  const hits = new Map<string, number[]>()

  function prune(key: string, at: number) {
    const list = hits.get(key)
    if (!list) return []
    const fresh = list.filter(t => at - t < windowMs)
    if (fresh.length) hits.set(key, fresh)
    else hits.delete(key)
    return fresh
  }

  function check(key: string): RateLimitResult {
    const at = now()
    const list = prune(key, at)
    if (list.length < limit) return { ok: true, retryAfterMs: 0 }
    return { ok: false, retryAfterMs: list[list.length - limit]! + windowMs - at }
  }

  function hit(key: string) {
    const at = now()
    const list = prune(key, at)
    list.push(at)
    hits.set(key, list)
  }

  function consume(key: string): RateLimitResult {
    const result = check(key)
    if (result.ok) hit(key)
    return result
  }

  function reset(key: string) {
    hits.delete(key)
  }

  return { check, hit, consume, reset }
}

export type RateLimiter = ReturnType<typeof createRateLimiter>
