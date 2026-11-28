import { describe, expect, it } from 'vitest'
import { createRealtimeClient } from '../../app/utils/realtimeClient'

class FakeSocket {
  readyState = 0
  sent: unknown[] = []
  onopen: ((ev: unknown) => void) | null = null
  onclose: ((ev: unknown) => void) | null = null
  onmessage: ((ev: { data: unknown }) => void) | null = null
  onerror: ((ev: unknown) => void) | null = null
  send(data: string) {
    this.sent.push(JSON.parse(data))
  }

  close() {
    this.readyState = 3
    this.onclose?.({})
  }

  open() {
    this.readyState = 1
    this.onopen?.({})
  }

  receive(frame: unknown) {
    this.onmessage?.({ data: JSON.stringify(frame) })
  }

  drop() {
    this.readyState = 3
    this.onclose?.({})
  }
}

const ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV'
const slide = (index: number) => ({ kind: 'event', topic: 't', message: { type: 'slide.changed', lectureId: ID, index } })

function setup() {
  const sockets: FakeSocket[] = []
  const timers: Array<() => void> = []
  const client = createRealtimeClient({
    url: () => 'ws://test/_ws',
    createSocket: () => {
      const s = new FakeSocket()
      sockets.push(s)
      return s
    },
    backoff: () => 0,
    setTimer: (fn) => {
      timers.push(fn)
      return timers.length
    },
    clearTimer: () => {},
  })
  return { client, sockets, timers }
}

describe('realtime client', () => {
  it('connects lazily and subscribes once the socket is open', () => {
    const { client, sockets } = setup()
    expect(sockets).toHaveLength(0)
    client.subscribe('t', () => {})
    expect(sockets).toHaveLength(1)
    sockets[0]!.open()
    expect(sockets[0]!.sent).toEqual([{ type: 'subscribe', topic: 't' }])
  })

  it('routes events to topic handlers', () => {
    const { client, sockets } = setup()
    const got: number[] = []
    client.subscribe('t', m => m.type === 'slide.changed' && got.push(m.index))
    sockets[0]!.open()
    sockets[0]!.receive(slide(2))
    sockets[0]!.receive({ kind: 'event', topic: 'other', message: slide(9).message })
    sockets[0]!.receive({ kind: 'event', topic: 't', message: { type: 'bogus' } })
    expect(got).toEqual([2])
  })

  it('shares one subscription per topic and unsubscribes after the last handler', () => {
    const { client, sockets } = setup()
    const off1 = client.subscribe('t', () => {})
    sockets[0]!.open()
    const off2 = client.subscribe('t', () => {})
    off1()
    expect(sockets[0]!.sent).toEqual([{ type: 'subscribe', topic: 't' }])
    off2()
    expect(sockets[0]!.sent).toEqual([{ type: 'subscribe', topic: 't' }, { type: 'unsubscribe', topic: 't' }])
  })

  it('reconnects, re-subscribes and notifies reconnect listeners', () => {
    const { client, sockets, timers } = setup()
    let reconnects = 0
    client.onReconnect(() => reconnects++)
    client.subscribe('a', () => {})
    client.subscribe('b', () => {})
    sockets[0]!.open()
    expect(reconnects).toBe(0)

    sockets[0]!.drop()
    expect(timers).toHaveLength(1)
    timers[0]!()
    expect(sockets).toHaveLength(2)
    sockets[1]!.open()
    expect(sockets[1]!.sent).toEqual([{ type: 'subscribe', topic: 'a' }, { type: 'subscribe', topic: 'b' }])
    expect(reconnects).toBe(1)
  })

  it('does not reconnect after close()', () => {
    const { client, sockets, timers } = setup()
    client.subscribe('a', () => {})
    sockets[0]!.open()
    client.close()
    expect(timers).toHaveLength(0)
  })
})
