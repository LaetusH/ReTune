import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { FeedbackEvent, QuestionModeration } from '#shared/types/domain'
import QuestionList from '~/components/feedback/QuestionList.vue'

const NOW = Date.parse('2026-01-01T12:00:00.000Z')
let n = 0
function question(text: string, moderation: QuestionModeration, partial: Partial<FeedbackEvent> = {}): FeedbackEvent {
  n++
  return {
    id: `01ARZ3NDEKTSV4RRFFQ69G5F${String(n).padStart(2, '0')}`,
    userId: `u${n}`,
    type: 'question',
    slideIndex: 0,
    text,
    answeredAt: null,
    moderation,
    moderationReason: moderation === 'spam' ? 'Meme' : null,
    moderationSource: moderation === 'pending' ? null : 'ai',
    example: null,
    createdAt: new Date(NOW - 1000).toISOString(),
    ...partial,
  }
}

const questions = [
  question('What is a monad?', 'useful', { createdAt: new Date(NOW - 120_000).toISOString() }),
  question('Checking this one', 'pending'),
  question('Stuck in pending', 'pending', { createdAt: new Date(NOW - 60_000).toISOString() }),
  question('Pizza later?', 'low_value'),
  question('lol meme', 'spam'),
  question('When is the exam?', 'administrative', { moderationReason: 'Exam date' }),
]

const texts = (wrapper: { findAll: (selector: string) => Array<{ find: (s: string) => { text: () => string } }> }) =>
  wrapper.findAll('[data-testid="question"]').map(item => item.find('p').text())

describe('QuestionList', () => {
  it('shows on-topic and administrative questions by default (and pending ones after the timeout)', async () => {
    const wrapper = await mountSuspended(QuestionList, { props: { questions, now: NOW } })
    expect(texts(wrapper)).toEqual(['Stuck in pending', 'What is a monad?', 'When is the exam?'])
    expect(wrapper.text()).toContain('On-topic (2)')
    const administrative = wrapper.find('[data-testid="questions-administrative"]')
    expect(administrative.text()).toContain('Administrative (1)')
    expect(administrative.text()).toContain('When is the exam?')
    // Not hidden, so no explanation.
    expect(administrative.find('[data-testid="moderation-note"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="toggle-filtered"]').text()).toBe('Show all (3 hidden)')
  })

  it('shows all questions grouped by category when toggled', async () => {
    const wrapper = await mountSuspended(QuestionList, { props: { questions, now: NOW } })
    await wrapper.find('[data-testid="toggle-filtered"]').trigger('click')
    expect(texts(wrapper)).toEqual(['Stuck in pending', 'What is a monad?', 'Checking this one', 'When is the exam?', 'Pizza later?', 'lol meme'])
    expect(wrapper.find('[data-testid="questions-low_value"]').text()).toContain('Low value (1)')
    const spam = wrapper.find('[data-testid="questions-spam"]')
    expect(spam.text()).toContain('Spam & memes (1)')
    expect(spam.find('[data-testid="moderation-note"]').text()).toBe('AI: Meme')
    expect(wrapper.find('[data-visibility="pending"]').text()).toContain('Checking…')
    expect(wrapper.find('[data-testid="toggle-filtered"]').text()).toBe('Hide filtered')
  })

  it('lists the newest questions on top and folds answered ones away', async () => {
    const answeredAt = new Date(NOW).toISOString()
    const list = [
      question('Older question', 'useful', { createdAt: new Date(NOW - 60_000).toISOString() }),
      question('Newer question', 'useful', { createdAt: new Date(NOW - 10_000).toISOString() }),
      question('Done on-topic', 'useful', { answeredAt }),
      question('Done administrative', 'administrative', { answeredAt }),
    ]
    const wrapper = await mountSuspended(QuestionList, { props: { questions: list, now: NOW } })
    expect(texts(wrapper)).toEqual(['Newer question', 'Older question'])
    expect(wrapper.find('[data-testid="questions-administrative"]').exists()).toBe(false)

    const toggle = wrapper.find('[data-testid="toggle-answered"]')
    expect(toggle.text()).toBe('Answered (2)')
    await toggle.trigger('click')
    const answered = wrapper.findAll('[data-testid="questions-answered"] [data-testid="question"]').map(item => item.find('p').text())
    expect(answered.sort()).toEqual(['Done administrative', 'Done on-topic'])
  })

  it('hides the toggle and section headings when nothing is filtered or administrative', async () => {
    const wrapper = await mountSuspended(QuestionList, { props: { questions: [questions[0]!], now: NOW } })
    expect(wrapper.find('[data-testid="toggle-filtered"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('On-topic')
  })

  it('emits moderation overrides in both directions', async () => {
    const wrapper = await mountSuspended(QuestionList, { props: { questions, now: NOW } })
    const useful = wrapper.find('[data-visibility="visible"]')
    expect(useful.find('[data-testid="moderate-useful"]').exists()).toBe(false)
    await useful.find('[data-testid="moderate-spam"]').trigger('click')

    await wrapper.find('[data-testid="toggle-filtered"]').trigger('click')
    const spam = wrapper.find('[data-testid="questions-spam"] [data-testid="question"]')
    expect(spam.find('[data-testid="moderate-spam"]').exists()).toBe(false)
    await spam.find('[data-testid="moderate-useful"]').trigger('click')

    const administrative = wrapper.find('[data-testid="questions-administrative"] [data-testid="question"]')
    expect(administrative.find('[data-testid="moderate-administrative"]').exists()).toBe(false)
    await administrative.find('[data-testid="moderate-useful"]').trigger('click')

    expect(wrapper.emitted('moderate')).toEqual([
      [questions[2]!.id, 'spam'],
      [questions[4]!.id, 'useful'],
      [questions[5]!.id, 'useful'],
    ])
  })
})
