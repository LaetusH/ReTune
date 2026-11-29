import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ExampleList from '~/components/feedback/ExampleList.vue'
import type { FeedbackExample } from '#shared/types/domain'
import type { ShownExample } from '~/composables/useExampleRequest'

function ready(text: string): FeedbackExample {
  return { status: 'ready', text, title: null, concept: null, source: { kind: 'current_slide', title: 'Week 3', slide: 2, url: null }, reason: null, lecturerRequestedAt: null }
}
const pending: FeedbackExample = { status: 'pending', text: null, title: null, concept: null, source: null, reason: null, lecturerRequestedAt: null }

const entry = (eventId: string, example: FeedbackExample | null, earlier = false): ShownExample => ({ eventId, example, earlier })

describe('ExampleList', () => {
  it('shows every example of the slide, marks earlier ones and offers another one', async () => {
    const wrapper = await mountSuspended(ExampleList, {
      props: { examples: [entry('b', ready('Second example')), entry('a', ready('First example'), true)], cooldown: 0, sending: false },
    })
    const cards = wrapper.findAll('[data-testid="example-card"]')
    expect(cards.map(c => c.find('[data-testid="example-text"]').text())).toEqual(['Second example', 'First example'])
    expect(cards[0]!.find('[data-testid="example-earlier"]').exists()).toBe(false)
    expect(cards[1]!.find('[data-testid="example-earlier"]').text()).toBe('Shown to you before')

    const another = wrapper.find('[data-testid="example-another"]')
    expect(another.text()).toBe('Request another example')
    await another.trigger('click')
    expect(wrapper.emitted('another')).toHaveLength(1)
    await cards[1]!.find('[data-testid="example-dismiss"]').trigger('click')
    expect(wrapper.emitted('dismiss')).toEqual([['a']])
  })

  it('lets the student ask the lecturer after an AI example, once per slide', async () => {
    const wrapper = await mountSuspended(ExampleList, {
      props: { examples: [entry('b', ready('Second')), entry('a', ready('First'), true)], cooldown: 0, sending: false },
    })
    const buttons = wrapper.findAll('[data-testid="example-ask-lecturer"]')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]!.text()).toBe('Still unclear? Ask my lecturer for an example')
    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('askLecturer')).toEqual([['a']])

    const asked = await mountSuspended(ExampleList, {
      props: { examples: [entry('b', ready('Second')), entry('a', { ...ready('First'), lecturerRequestedAt: '2026-01-01T12:00:00.000Z' }, true)], cooldown: 0, sending: false },
    })
    expect(asked.findAll('[data-testid="example-ask-lecturer"]')).toHaveLength(0)
    expect(asked.find('[data-testid="example-lecturer-asked"]').text()).toBe('Your lecturer was asked for an example.')
  })

  it('waits for the cooldown, and offers no other example while one is being looked up', async () => {
    const cooling = await mountSuspended(ExampleList, { props: { examples: [entry('a', ready('Example'), true)], cooldown: 12, sending: false } })
    const another = cooling.find('[data-testid="example-another"]')
    expect(another.text()).toBe('Request another example (12 s)')
    expect(another.attributes('disabled')).toBeDefined()

    const looking = await mountSuspended(ExampleList, { props: { examples: [entry('b', pending), entry('a', ready('Example'), true)], cooldown: 0, sending: false } })
    expect(looking.text()).toContain('Looking for an example')
    expect(looking.find('[data-testid="example-another"]').exists()).toBe(false)
  })
})
