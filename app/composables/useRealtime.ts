import type { RealtimeMessage, RealtimeMessageOf, RealtimeMessageType } from '#shared/types/realtime'

let client: RealtimeClient | null = null
const connected = ref(false)

function getClient() {
  client ??= createRealtimeClient({
    url: () => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/_ws`,
    onStatus: (value) => {
      connected.value = value
    },
  })
  return client
}

/**
 * One shared WebSocket per tab. `subscribe` returns an unsubscribe function and
 * also cleans up automatically when the calling scope is disposed. On the server
 * (SSR) all calls are no-ops.
 */
export function useRealtime() {
  function subscribe(topic: string, handler: (message: RealtimeMessage) => void) {
    if (import.meta.server) return () => {}
    const off = getClient().subscribe(topic, handler)
    if (getCurrentScope()) onScopeDispose(off)
    return off
  }

  /** Like `subscribe`, but only for one message type. */
  function on<T extends RealtimeMessageType>(topic: string, type: T, handler: (message: RealtimeMessageOf<T>) => void) {
    return subscribe(topic, (message) => {
      if (message.type === type) handler(message as RealtimeMessageOf<T>)
    })
  }

  /** Runs after every reconnect; use it to re-fetch state over REST. */
  function onReconnect(listener: () => void) {
    if (import.meta.server) return () => {}
    const off = getClient().onReconnect(listener)
    if (getCurrentScope()) onScopeDispose(off)
    return off
  }

  return { subscribe, on, onReconnect, connected: readonly(connected) }
}
