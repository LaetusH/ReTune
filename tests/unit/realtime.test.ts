import { describe, expect, it } from 'vitest'
import { createRealtimeRegistry } from '../../server/utils/realtime'
import { parseTopic, realtimeMessageSchema, serverFrameSchema, topics } from '../../shared/types/realtime'

function fakePeer(id: string) {
  const received: unknown[] = []
  return { id, received, send: (data: string) => received.push(JSON.parse(data)) }
}

const ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV'
const started = { type: 'lecture.started', courseId: ID, lectureId: ID } as const

describe('realtime registry', () => {
  it('publishes only to subscribers of the topic', () => {
    const registry = createRealtimeRegistry()
    const a = fakePeer('a')
    const b = fakePeer('b')
    registry.subscribe(a, 'course:1')
    registry.subscribe(b, 'course:2')

    expect(registry.publish('course:1', started)).toBe(1)
    expect(a.received).toEqual([{ kind: 'event', topic: 'course:1', message: started }])
    expect(b.received).toEqual([])
  })

  it('subscribing twice delivers once', () => {
    const registry = createRealtimeRegistry()
    const a = fakePeer('a')
    registry.subscribe(a, 't')
    registry.subscribe(a, 't')
    registry.publish('t', started)
    expect(a.received).toHaveLength(1)
  })

  it('unsubscribe stops delivery for that topic only', () => {
    const registry = createRealtimeRegistry()
    const a = fakePeer('a')
    registry.subscribe(a, 't1')
    registry.subscribe(a, 't2')
    registry.unsubscribe(a, 't1')
    expect(registry.publish('t1', started)).toBe(0)
    expect(registry.publish('t2', started)).toBe(1)
    expect(registry.topicsOf(a)).toEqual(['t2'])
  })

  it('removePeer drops all subscriptions and empty topics', () => {
    const registry = createRealtimeRegistry()
    const a = fakePeer('a')
    const b = fakePeer('b')
    registry.subscribe(a, 't1')
    registry.subscribe(a, 't2')
    registry.subscribe(b, 't2')
    registry.removePeer(a)
    expect(registry.subscriberCount('t1')).toBe(0)
    expect(registry.subscriberCount('t2')).toBe(1)
    expect(registry.topicsOf(a)).toEqual([])
    registry.publish('t2', started)
    expect(a.received).toEqual([])
    expect(b.received).toHaveLength(1)
  })

  it('a throwing peer does not stop delivery to others', () => {
    const registry = createRealtimeRegistry()
    const broken = {
      id: 'x',
      send: () => {
        throw new Error('closed')
      },
    }
    const ok = fakePeer('ok')
    registry.subscribe(broken, 't')
    registry.subscribe(ok, 't')
    expect(registry.publish('t', started)).toBe(1)
    expect(ok.received).toHaveLength(1)
  })
})

describe('realtime topics and messages', () => {
  it('builds and parses topics', () => {
    expect(parseTopic(topics.course(ID))).toEqual({ kind: 'course', id: ID })
    expect(parseTopic(topics.lectureFeedback(ID))).toEqual({ kind: 'lectureFeedback', id: ID })
    expect(parseTopic(topics.lectureSlides(ID))).toEqual({ kind: 'lectureSlides', id: ID })
    expect(parseTopic(topics.courseDecks(ID))).toEqual({ kind: 'courseDecks', id: ID })
    expect(parseTopic(`course:${ID}:other`)).toBeNull()
    expect(parseTopic('course:nope')).toBeNull()
    expect(parseTopic(`lecture:${ID}:other`)).toBeNull()
  })

  it('validates messages and frames', () => {
    expect(realtimeMessageSchema.safeParse({ type: 'slide.changed', lectureId: ID, index: 3 }).success).toBe(true)
    expect(realtimeMessageSchema.safeParse({ type: 'slide.changed', lectureId: ID }).success).toBe(false)
    expect(realtimeMessageSchema.safeParse({ type: 'unknown' }).success).toBe(false)
    expect(serverFrameSchema.safeParse({ kind: 'subscribed', topic: 't' }).success).toBe(true)
  })
})
