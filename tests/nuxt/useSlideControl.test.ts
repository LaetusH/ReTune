import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import type { RealtimeMessage } from '#shared/types/realtime'
import { useSlideControl } from '~/composables/useSlideControl'

const { handlers } = vi.hoisted(() => ({ handlers: new Map<string, (m: RealtimeMessage) => void>() }))

mockNuxtImport('useRealtime', () => () => ({
  subscribe: (topic: string, handler: (m: RealtimeMessage) => void) => {
    handlers.set(topic, handler)
    return () => handlers.delete(topic)
  },
  on: () => () => {},
  onReconnect: () => () => {},
  connected: ref(true),
}))

const LECTURE = '01ARZ3NDEKTSV4RRFFQ69G5FAV'
const push = (index: number) => handlers.get(`lecture:${LECTURE}:slides`)!({ type: 'slide.changed', lectureId: LECTURE, index })

interface Pending {
  body: { index: number }
  resolve: (value: { index: number }) => void
  reject: (error: unknown) => void
}

const flush = () => new Promise(r => setTimeout(r, 0))

describe('useSlideControl', () => {
  let requests: Pending[]
  let wrapper: VueWrapper | undefined

  beforeEach(() => {
    requests = []
    handlers.clear()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  const request = (index: number) => new Promise<{ index: number }>((resolve, reject) => {
    requests.push({ body: { index }, resolve, reject })
  })

  /** Runs the composable inside a component so useI18n/useToast have a setup context. */
  async function setup(initial = 0, pageCount = 10) {
    const init = ref(initial)
    let control!: ReturnType<typeof useSlideControl>
    const Harness = defineComponent({
      setup() {
        control = useSlideControl(LECTURE, { initial: init, pageCount, request })
        return () => h('div')
      },
    })
    wrapper = await mountSuspended(Harness)
    return { control, init }
  }

  it('updates optimistically and sends a PUT', async () => {
    const { control } = await setup(2)
    control.next()
    expect(control.index.value).toBe(3)
    expect(requests.map(r => r.body)).toEqual([{ index: 3 }])
  })

  it('clamps locally and does not send no-op requests', async () => {
    const { control } = await setup(9, 10)
    control.next()
    expect(control.index.value).toBe(9)
    expect(requests).toHaveLength(0)
    control.goTo(-3)
    expect(control.index.value).toBe(0)
  })

  it('keeps one request in flight and coalesces later targets', async () => {
    const { control } = await setup(0)
    control.next()
    control.next()
    control.next()
    expect(control.index.value).toBe(3)
    expect(requests).toHaveLength(1)

    requests[0]!.resolve({ index: 1 })
    await flush()
    // Still showing the newest target while it is being sent.
    expect(control.index.value).toBe(3)
    expect(requests.map(r => r.body.index)).toEqual([1, 3])

    requests[1]!.resolve({ index: 3 })
    await flush()
    expect(control.index.value).toBe(3)
  })

  it('takes the server value from the response (server clamps)', async () => {
    const { control } = await setup(0)
    control.goTo(5)
    requests[0]!.resolve({ index: 4 })
    await flush()
    expect(control.index.value).toBe(4)
  })

  it('applies pushes from the other window when idle', async () => {
    const { control } = await setup(0)
    push(7)
    expect(control.index.value).toBe(7)
  })

  it('ignores pushes while a request is pending; the response wins', async () => {
    const { control } = await setup(0)
    control.goTo(5)
    push(2)
    expect(control.index.value).toBe(5)
    requests[0]!.resolve({ index: 5 })
    await flush()
    expect(control.index.value).toBe(5)
  })

  it('rolls back to the last confirmed index on error', async () => {
    const { control } = await setup(4)
    control.next()
    expect(control.index.value).toBe(5)
    requests[0]!.reject(Object.assign(new Error('boom'), { data: { data: { code: 'forbidden' } } }))
    await flush()
    expect(control.index.value).toBe(4)
  })

  it('follows external resets of the initial index (deck.changed)', async () => {
    const { control, init } = await setup(6)
    init.value = 0
    await nextTick()
    expect(control.index.value).toBe(0)
  })
})
