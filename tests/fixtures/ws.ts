import { url } from '@nuxt/test-utils/e2e'
import type { RealtimeMessage, ServerFrame } from '../../shared/types/realtime'

export interface WsClient {
  socket: WebSocket
  frames: ServerFrame[]
  /** Subscribes and resolves with the server's answer (`subscribed` or `error`). */
  subscribe: (topic: string) => Promise<ServerFrame>
  /** Resolves with the next (or an already received, unconsumed) event of this type. */
  waitFor: <T extends RealtimeMessage['type']>(type: T, timeoutMs?: number) => Promise<Extract<RealtimeMessage, { type: T }>>
  close: () => void
}

/** Opens `/_ws` with the given cookie (Node 24's WebSocket accepts custom headers). */
export function wsClient(cookie: string): Promise<WsClient> {
  const wsUrl = url('/_ws').replace(/^http/, 'ws')
  // @ts-expect-error undici's WebSocket accepts a non-standard `headers` option.
  const socket = new WebSocket(wsUrl, { headers: cookie ? { cookie } : {} })
  const frames: ServerFrame[] = []
  const consumed = new Set<ServerFrame>()
  const listeners = new Set<() => void>()

  socket.addEventListener('message', (event) => {
    frames.push(JSON.parse(String(event.data)))
    for (const l of [...listeners]) l()
  })

  function next<F extends ServerFrame>(predicate: (f: ServerFrame) => f is F, timeoutMs = 5000): Promise<F> {
    return new Promise((resolve, reject) => {
      const check = () => {
        const frame = frames.find(f => !consumed.has(f) && predicate(f))
        if (!frame) return false
        consumed.add(frame)
        listeners.delete(check)
        clearTimeout(timer)
        resolve(frame as F)
        return true
      }
      const timer = setTimeout(() => {
        listeners.delete(check)
        reject(new Error(`Timed out waiting for frame; got ${JSON.stringify(frames)}`))
      }, timeoutMs)
      if (!check()) listeners.add(check)
    })
  }

  const client: WsClient = {
    socket,
    frames,
    subscribe(topic) {
      socket.send(JSON.stringify({ type: 'subscribe', topic }))
      return next((f): f is ServerFrame => (f.kind === 'subscribed' || f.kind === 'error') && f.topic === topic)
    },
    async waitFor(type, timeoutMs) {
      const frame = await next(
        (f): f is Extract<ServerFrame, { kind: 'event' }> => f.kind === 'event' && f.message.type === type,
        timeoutMs,
      )
      return frame.message as never
    },
    close: () => socket.close(),
  }

  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve(client), { once: true })
    socket.addEventListener('error', () => reject(new Error('WebSocket connection failed')), { once: true })
  })
}

/** Resolves true if the connection is rejected (closed/errored before or right after opening). */
export function wsRejected(cookie: string): Promise<boolean> {
  const wsUrl = url('/_ws').replace(/^http/, 'ws')
  // @ts-expect-error undici's WebSocket accepts a non-standard `headers` option.
  const socket = new WebSocket(wsUrl, { headers: cookie ? { cookie } : {} })
  return new Promise((resolve) => {
    socket.addEventListener('open', () => {
      socket.close()
      resolve(false)
    })
    socket.addEventListener('error', () => resolve(true))
  })
}
