import type { Me } from '#shared/types/domain'

const offset = ref(0)
const now = ref(Date.now())
let ticker: ReturnType<typeof setInterval> | null = null
let users = 0

/**
 * Server-aligned clock: `now` is `Date.now()` corrected by the offset measured
 * from `/api/me`'s `serverTime`, ticking every second while in use.
 */
export function useServerClock() {
  // The module-level `now` never ticks on the server (and is shared by all requests): render with the
  // time of this request instead of the time the server started.
  if (import.meta.server) return { now: readonly(ref(Date.now())), offset: readonly(offset) }
  if (import.meta.client) {
    users++
    if (!ticker) {
      $fetch<Me>('/api/me').then((me) => {
        offset.value = me.serverTime - Date.now()
      }).catch(() => {})
      ticker = setInterval(() => {
        now.value = Date.now() + offset.value
      }, 1000)
    }
    onScopeDispose(() => {
      users--
      if (!users && ticker) {
        clearInterval(ticker)
        ticker = null
      }
    })
  }
  return { now: readonly(now), offset: readonly(offset) }
}

/** `h:mm:ss` / `m:ss` for a duration in ms (locale-neutral digits). */
export function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}
