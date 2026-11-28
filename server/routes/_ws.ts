import type { User } from '#auth-utils'
import type { ServerFrame } from '../../shared/types/realtime'
import { clientFrameSchema } from '../../shared/types/realtime'

/** Resolved session user per open peer (a promise, so early messages can await it). */
const peerUsers = new Map<string, Promise<User | null>>()

function send(peer: { send: (data: string) => unknown }, frame: ServerFrame) {
  peer.send(JSON.stringify(frame))
}

/**
 * Single WebSocket endpoint. Clients may only subscribe/unsubscribe to topics;
 * all mutations go through REST, whose handlers call `publish()`.
 */
export default defineWebSocketHandler({
  async upgrade(request) {
    // Throws a 401 Response, which rejects the upgrade.
    await requireUserSession(request)
  },

  open(peer) {
    peerUsers.set(peer.id, requireUserSession(peer).then(s => s.user).catch(() => null))
  },

  async message(peer, raw) {
    let data: unknown
    try {
      data = JSON.parse(raw.text())
    }
    catch {
      return send(peer, { kind: 'error', code: 'validation' })
    }
    const parsed = clientFrameSchema.safeParse(data)
    if (!parsed.success) return send(peer, { kind: 'error', code: 'validation' })

    const { type, topic } = parsed.data
    if (type === 'unsubscribe') {
      realtime.unsubscribe(peer, topic)
      return
    }

    const user = await peerUsers.get(peer.id)
    if (!user) return send(peer, { kind: 'error', topic, code: 'unauthorized' })

    if (!(await canSubscribe(user, topic))) {
      return send(peer, { kind: 'error', topic, code: 'forbidden' })
    }
    realtime.subscribe(peer, topic)
    send(peer, { kind: 'subscribed', topic })
  },

  close(peer) {
    realtime.removePeer(peer)
    peerUsers.delete(peer.id)
  },

  error(peer) {
    realtime.removePeer(peer)
    peerUsers.delete(peer.id)
  },
})
