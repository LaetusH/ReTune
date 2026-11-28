import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FeedbackButtons from '~/components/feedback/FeedbackButtons.vue'

describe('FeedbackButtons', () => {
  it('renders the four buttons in English', async () => {
    const wrapper = await mountSuspended(FeedbackButtons)
    const text = wrapper.text()
    for (const label of ['Too fast', 'Too slow', 'Need an example', 'Ask a question']) {
      expect(text).toContain(label)
    }
  })

  it('emits send with the type, and ask for questions', async () => {
    const wrapper = await mountSuspended(FeedbackButtons)
    await wrapper.find('[data-testid="feedback-too_fast"]').trigger('click')
    await wrapper.find('[data-testid="feedback-need_example"]').trigger('click')
    await wrapper.find('[data-testid="feedback-question"]').trigger('click')
    expect(wrapper.emitted('send')).toEqual([['too_fast'], ['need_example']])
    expect(wrapper.emitted('ask')).toHaveLength(1)
  })

  it('disables a button during its cooldown and shows the countdown', async () => {
    const wrapper = await mountSuspended(FeedbackButtons, { props: { cooldowns: { too_slow: 12 } } })
    const slow = wrapper.find('[data-testid="feedback-too_slow"]')
    expect(slow.attributes('disabled')).toBeDefined()
    expect(slow.text()).toContain('again in 12 s')
    await slow.trigger('click')
    expect(wrapper.emitted('send')).toBeUndefined()

    const fast = wrapper.find('[data-testid="feedback-too_fast"]')
    expect(fast.attributes('disabled')).toBeUndefined()
    expect(fast.find('[data-testid="cooldown"]').exists()).toBe(false)
  })

  it('a pending signal only blocks its own button', async () => {
    const wrapper = await mountSuspended(FeedbackButtons, { props: { sending: ['too_fast'] } })
    expect(wrapper.find('[data-testid="feedback-too_fast"]').attributes('disabled')).toBeDefined()
    const example = wrapper.find('[data-testid="feedback-need_example"]')
    expect(example.attributes('disabled')).toBeUndefined()
    await example.trigger('click')
    expect(wrapper.emitted('send')).toEqual([['need_example']])
  })
})
