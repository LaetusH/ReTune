import type { RealtimeMessage, ServerFrame } from '../../shared/types/realtime'

/** The minimal peer surface the registry needs; crossws peers satisfy it. */
export interface RealtimePeer {
  id: string
  send: (data: string) => unknown
}

/**
 * In-process topic registry: `Map<topic, Set<peer>>`.
 * Single instance only. Scaling out needs a shared pub/sub (e.g. Redis) behind `publish`.
 */
export function createRealtimeRegistry() {
  const byTopic = new Map<string, Set<RealtimePeer>>()
  const byPeer = new Map<string, Set<string>>()

  function subscribe(peer: RealtimePeer, topic: string) {
    let peers = byTopic.get(topic)
    if (!peers) byTopic.set(topic, (peers = new Set()))
    peers.add(peer)
    let peerTopics = byPeer.get(peer.id)
    if (!peerTopics) byPeer.set(peer.id, (peerTopics = new Set()))
    peerTopics.add(topic)
  }

  function unsubscribe(peer: RealtimePeer, topic: string) {
    const peers = byTopic.get(topic)
    if (peers) {
      for (const p of peers) if (p.id === peer.id) peers.delete(p)
      if (!peers.size) byTopic.delete(topic)
    }
    byPeer.get(peer.id)?.delete(topic)
  }

  function removePeer(peer: RealtimePeer) {
    for (const topic of byPeer.get(peer.id) ?? []) {
      const peers = byTopic.get(topic)
      if (!peers) continue
      for (const p of peers) if (p.id === peer.id) peers.delete(p)
      if (!peers.size) byTopic.delete(topic)
    }
    byPeer.delete(peer.id)
  }

  /** Sends to every subscriber of `topic`; returns how many peers received it. */
  function publish(topic: string, message: RealtimeMessage) {
    const peers = byTopic.get(topic)
    if (!peers?.size) return 0
    const frame: ServerFrame = { kind: 'event', topic, message }
    const data = JSON.stringify(frame)
    let sent = 0
    for (const peer of peers) {
      try {
        peer.send(data)
        sent++
      }
      catch {
        // A broken socket is cleaned up by its close handler.
      }
    }
    return sent
  }

  function subscriberCount(topic: string) {
    return byTopic.get(topic)?.size ?? 0
  }

  function topicsOf(peer: RealtimePeer) {
    return [...(byPeer.get(peer.id) ?? [])]
  }

  return { subscribe, unsubscribe, removePeer, publish, subscriberCount, topicsOf }
}

export type RealtimeRegistry = ReturnType<typeof createRealtimeRegistry>

/** The process-wide registry used by the WebSocket route and REST handlers. */
export const realtime = createRealtimeRegistry()

export function publish(topic: string, message: RealtimeMessage) {
  return realtime.publish(topic, message)
}
