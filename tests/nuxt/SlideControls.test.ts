import { afterEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import SlideControls from '~/components/slides/SlideControls.vue'

function press(key: string, init: KeyboardEventInit = {}) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
}

describe('SlideControls', () => {
  let wrapper: VueWrapper | undefined
  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it('shows a 1-based counter', async () => {
    wrapper = await mountSuspended(SlideControls, { props: { index: 2, pageCount: 24 } })
    expect(wrapper.find('[data-testid="slide-counter"]').text()).toBe('3 / 24')
  })

  it('maps presenter and clicker keys to next/prev', async () => {
    wrapper = await mountSuspended(SlideControls, { props: { index: 3, pageCount: 10 } })
    for (const key of ['ArrowRight', 'ArrowDown', ' ', 'PageDown']) press(key)
    for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp']) press(key)
    expect(wrapper.emitted('next')).toHaveLength(4)
    expect(wrapper.emitted('prev')).toHaveLength(3)
  })

  it('maps Home/End to the first/last slide', async () => {
    wrapper = await mountSuspended(SlideControls, { props: { index: 3, pageCount: 10 } })
    press('Home')
    press('End')
    expect(wrapper.emitted('go')).toEqual([[0], [9]])
  })

  it('ignores keys with modifiers, while typing, and when disabled', async () => {
    wrapper = await mountSuspended(SlideControls, { props: { index: 3, pageCount: 10 } })
    press('ArrowRight', { ctrlKey: true })
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    input.remove()
    expect(wrapper.emitted('next')).toBeUndefined()

    await wrapper.setProps({ keyboard: false })
    press('ArrowRight')
    expect(wrapper.emitted('next')).toBeUndefined()
  })

  it('buttons emit and are disabled at the edges', async () => {
    wrapper = await mountSuspended(SlideControls, { props: { index: 0, pageCount: 2, keyboard: false } })
    const [prev, next] = wrapper.findAll('button')
    expect(prev!.attributes('disabled')).toBeDefined()
    await next!.trigger('click')
    expect(wrapper.emitted('next')).toHaveLength(1)
  })

  it('stops listening after unmount', async () => {
    const mounted = await mountSuspended(SlideControls, { props: { index: 1, pageCount: 5 } })
    mounted.unmount()
    press('ArrowRight')
    expect(mounted.emitted('next')).toBeUndefined()
  })
})
