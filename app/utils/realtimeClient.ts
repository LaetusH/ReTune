import type { ClientFrame, RealtimeMessage } from '#shared/types/realtime'
import { serverFrameSchema } from '#shared/types/realtime'

export type RealtimeHandler = (message: RealtimeMessage) => void

interface SocketLike {
  readyState: number
  send: (data: string) => void
  close: () => void
  onopen: ((ev: unknown) => void) | null
  onclose: ((ev: unknown) => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
  onerror: ((ev: unknown) => void) | null
}

export interface RealtimeClientOptions {
  url: () => string
  createSocket?: (url: string) => SocketLike
  /** Backoff in ms for the n-th consecutive reconnect attempt. */
  backoff?: (attempt: number) => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
  onStatus?: (connected: boolean) => void
}

const OPEN = 1

export const defaultBackoff = (attempt: number) => Math.min(10_000, 500 * 2 ** attempt) * (0.75 + Math.random() * 0.5)

/**
 * One socket, many topic handlers. Connects lazily on the first subscription,
 * reconnects with backoff, re-subscribes after reconnect and notifies
 * `onReconnect` listeners so they can re-fetch state over REST (pushes are not replayed).
 */
export function createRealtimeClient(options: RealtimeClientOptions) {
  const createSocket = options.createSocket ?? (url => new WebSocket(url) as unknown as SocketLike)
  const backoff = options.backoff ?? defaultBackoff
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = options.clearTimer ?? (h => clearTimeout(h as ReturnType<typeof setTimeout>))

  const handlers = new Map<string, Set<RealtimeHandler>>()
  const reconnectListeners = new Set<() => void>()
  let socket: SocketLike | null = null
  let attempt = 0
  let timer: unknown = null
  let hasConnectedBefore = false
  let stopped = false

  function sendFrame(frame: ClientFrame) {
    if (socket?.readyState === OPEN) socket.send(JSON.stringify(frame))
  }

  function connect() {
    if (socket || stopped) return
    const ws = createSocket(options.url())
    socket = ws
    ws.onopen = () => {
      attempt = 0
      options.onStatus?.(true)
      for (const topic of handlers.keys()) sendFrame({ type: 'subscribe', topic })
      if (hasConnectedBefore) for (const l of [...reconnectListeners]) l()
      hasConnectedBefore = true
    }
    ws.onmessage = (event) => {
      let data: unknown
      try {
        data = JSON.parse(String(event.data))
      }
      catch {
        return
      }
      const frame = serverFrameSchema.safeParse(data)
      if (!frame.success || frame.data.kind !== 'event') return
      for (const handler of [...(handlers.get(frame.data.topic) ?? [])]) handler(frame.data.message)
    }
    ws.onclose = () => {
      if (socket !== ws) return
      socket = null
      options.onStatus?.(false)
      scheduleReconnect()
    }
    ws.onerror = () => {
      // onclose follows and schedules the reconnect.
    }
  }

  function scheduleReconnect() {
    if (stopped || !handlers.size || timer !== null) return
    timer = setTimer(() => {
      timer = null
      connect()
    }, backoff(attempt++))
  }

  function subscribe(topic: string, handler: RealtimeHandler) {
    let set = handlers.get(topic)
    const isNewTopic = !set
    if (!set) handlers.set(topic, (set = new Set()))
    set.add(handler)
    if (!socket) connect()
    else if (isNewTopic) sendFrame({ type: 'subscribe', topic })

    return () => {
      const current = handlers.get(topic)
      if (!current?.delete(handler)) return
      if (!current.size) {
        handlers.delete(topic)
        sendFrame({ type: 'unsubscribe', topic })
      }
    }
  }

  function onReconnect(listener: () => void) {
    reconnectListeners.add(listener)
    return () => {
      reconnectListeners.delete(listener)
    }
  }

  function close() {
    stopped = true
    if (timer !== null) clearTimer(timer)
    timer = null
    const ws = socket
    socket = null
    ws?.close()
  }

  return { subscribe, onReconnect, close, topics: () => [...handlers.keys()] }
}

export type RealtimeClient = ReturnType<typeof createRealtimeClient>
