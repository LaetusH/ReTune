import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FeedbackPanel from '~/components/feedback/FeedbackPanel.vue'
import { aggregate } from '#shared/utils/feedbackAggregate'
import type { FeedbackEvent } from '#shared/types/domain'

const NOW = Date.parse('2026-01-01T12:00:00.000Z')
let n = 0
function event(partial: Partial<FeedbackEvent>): FeedbackEvent {
  n++
  return {
    id: `01ARZ3NDEKTSV4RRFFQ69G5F${String(n).padStart(2, '0')}`,
    userId: `u${n}`,
    type: 'too_fast',
    slideIndex: 0,
    text: null,
    answeredAt: null,
    moderation: partial.type === 'question' ? 'useful' : null,
    moderationReason: null,
    moderationSource: partial.type === 'question' ? 'ai' : null,
    example: null,
    questionGroupId: null,
    createdAt: new Date(NOW - 1000).toISOString(),
    ...partial,
  }
}

describe('FeedbackPanel', () => {
  const events = [
    event({ type: 'too_fast', userId: 'a' }),
    event({ type: 'too_fast', userId: 'b' }),
    event({ type: 'too_slow', userId: 'c' }),
    event({ type: 'need_example', userId: 'a' }),
    event({ type: 'question', userId: 'd', text: 'What is a monad?', slideIndex: 4 }),
    event({ type: 'question', userId: 'e', text: 'Old one', answeredAt: new Date(NOW).toISOString() }),
  ]
  const questions = events.filter(e => e.type === 'question')

  it('renders the aggregate', async () => {
    const wrapper = await mountSuspended(FeedbackPanel, {
      props: { aggregate: aggregate(events, NOW, 120_000, 30), questions, now: NOW },
    })
    expect(wrapper.find('[data-testid="count-too_fast"]').text()).toBe('2')
    expect(wrapper.find('[data-testid="count-too_slow"]').text()).toBe('1')
    expect(wrapper.find('[data-testid="count-need_example"]').text()).toBe('1')
    expect(wrapper.find('[data-testid="active-students"]').text()).toBe('5 of 30 students active')
    expect(wrapper.text()).toContain('What is a monad?')
    expect(wrapper.text()).toContain('slide 5')
  })

  it('folds answered questions away and emits answer', async () => {
    const wrapper = await mountSuspended(FeedbackPanel, {
      props: { aggregate: aggregate(events, NOW), questions, now: NOW },
    })
    const items = wrapper.findAll('[data-testid="question"]')
    expect(items).toHaveLength(1)
    expect(items[0]!.text()).toContain('What is a monad?')
    await items[0]!.find('[data-testid="mark-answered"]').trigger('click')
    expect(wrapper.emitted('answer')).toEqual([[questions[0]!.id]])

    await wrapper.find('[data-testid="toggle-answered"]').trigger('click')
    const answered = wrapper.find('[data-testid="questions-answered"] [data-testid="question"]')
    expect(answered.text()).toContain('Old one')
    expect(answered.find('[data-testid="mark-answered"]').exists()).toBe(false)
  })
})
