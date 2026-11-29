import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { FeedbackEvent, QuestionModeration } from '#shared/types/domain'
import QuestionList from '~/components/feedback/QuestionList.vue'
import { provideSlideDecks } from '~/composables/useSlideLabels'

const NOW = Date.parse('2026-01-01T12:00:00.000Z')
let n = 0
function question(text: string, moderation: QuestionModeration, partial: Partial<FeedbackEvent> = {}): FeedbackEvent {
  n++
  return {
    id: `01ARZ3NDEKTSV4RRFFQ69G5F${String(n).padStart(2, '0')}`,
    userId: `u${n}`,
    type: 'question',
    deckId: 'D1',
    slideIndex: 0,
    text,
    answeredAt: null,
    moderation,
    moderationReason: moderation === 'spam' ? 'Meme' : null,
    moderationSource: moderation === 'pending' ? null : 'ai',
    example: null,
    questionGroupId: null,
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

  describe('similar questions', () => {
    const grouped = [
      question('Single question', 'useful', { questionGroupId: 'G1', createdAt: new Date(NOW - 300_000).toISOString() }),
      question('What is a monad?', 'useful', { questionGroupId: 'G2', slideIndex: 2 }),
      question('monads??', 'useful', { questionGroupId: 'G2', slideIndex: 4 }),
      question('I still do not get monads', 'useful', { questionGroupId: 'G2', slideIndex: 4 }),
    ]
    const summaries = { G1: null, G2: 'What is a monad and how is it used?' }

    it('shows the summary first (most students), with the originals behind a click', async () => {
      const wrapper = await mountSuspended(QuestionList, { props: { questions: grouped, summaries, now: NOW } })
      expect(texts(wrapper)).toEqual(['What is a monad and how is it used?', 'Single question'])
      const group = wrapper.find('[data-count="3"]')
      expect(group.find('[data-testid="question-students"]').text()).toBe('Asked by 3 students')
      expect(group.find('[data-testid="question-summarised"]').text()).toBe('AI summary')
      expect(group.text()).toContain('slides 3, 5')
      expect(wrapper.text()).not.toContain('monads??')
      expect(wrapper.find('[data-count="1"] [data-testid="toggle-originals"]').exists()).toBe(false)

      await group.find('[data-testid="toggle-originals"]').trigger('click')
      expect(group.findAll('[data-testid="original-question"]').map(item => item.find('span').text()))
        .toEqual(['What is a monad?', 'monads??', 'I still do not get monads'])
      expect(group.find('[data-testid="toggle-originals"]').text()).toBe('Hide original questions')
    })

    it('acts on the group through its first question and splits single questions out', async () => {
      const wrapper = await mountSuspended(QuestionList, { props: { questions: grouped, summaries, now: NOW } })
      const group = wrapper.find('[data-count="3"]')
      await group.find('[data-testid="mark-answered"]').trigger('click')
      await group.find('[data-testid="moderate-spam"]').trigger('click')
      await group.find('[data-testid="toggle-originals"]').trigger('click')
      await group.findAll('[data-testid="split-question"]')[1]!.trigger('click')
      expect(wrapper.emitted('answer')).toEqual([[grouped[1]!.id]])
      expect(wrapper.emitted('moderate')).toEqual([[grouped[1]!.id, 'spam']])
      expect(wrapper.emitted('split')).toEqual([[grouped[2]!.id]])
    })

    it('counts one student asking twice once and shows the first question without a summary', async () => {
      const same = [
        question('Repeat the proof?', 'useful', { questionGroupId: 'G', userId: 'x' }),
        question('Repeat the proof please', 'useful', { questionGroupId: 'G', userId: 'x' }),
      ]
      const wrapper = await mountSuspended(QuestionList, { props: { questions: same, now: NOW } })
      expect(texts(wrapper)).toEqual(['Repeat the proof?'])
      expect(wrapper.find('[data-testid="question-students"]').text()).toBe('2 similar questions')
      expect(wrapper.find('[data-testid="question-summarised"]').exists()).toBe(false)
    })

    it('summarises low-value questions in their section behind "Show all"', async () => {
      const list = [
        question('Pizza after class?', 'low_value', { questionGroupId: 'L' }),
        question('pizza later??', 'low_value', { questionGroupId: 'L' }),
        question('lol meme', 'spam'),
      ]
      const wrapper = await mountSuspended(QuestionList, { props: { questions: list, summaries: { L: 'Pizza after the lecture?' }, now: NOW } })
      expect(wrapper.find('[data-testid="toggle-filtered"]').text()).toBe('Show all (2 hidden)')
      await wrapper.find('[data-testid="toggle-filtered"]').trigger('click')
      const lowValue = wrapper.find('[data-testid="questions-low_value"]')
      expect(lowValue.text()).toContain('Low value (1)')
      expect(lowValue.find('p').text()).toBe('Pizza after the lecture?')
      expect(lowValue.find('[data-testid="question-students"]').text()).toBe('Asked by 2 students')
      expect(wrapper.find('[data-testid="questions-spam"] [data-testid="toggle-originals"]').exists()).toBe(false)
    })

    it('folds answered groups away as one entry each; a partly answered group stays open', async () => {
      const answeredAt = new Date(NOW).toISOString()
      const list = [
        question('Answered a', 'useful', { questionGroupId: 'A', answeredAt }),
        question('Answered b', 'useful', { questionGroupId: 'A', answeredAt }),
        question('Partly a', 'useful', { questionGroupId: 'P', answeredAt }),
        question('Partly b', 'useful', { questionGroupId: 'P' }),
        question('Open later', 'useful', { questionGroupId: 'B' }),
      ]
      const wrapper = await mountSuspended(QuestionList, { props: { questions: list, summaries: { A: 'Answered summary', P: 'Partly summary' }, now: NOW } })
      expect(texts(wrapper)).toEqual(['Partly summary', 'Open later'])
      const toggle = wrapper.find('[data-testid="toggle-answered"]')
      expect(toggle.text()).toBe('Answered (1)')
      await toggle.trigger('click')
      const answered = wrapper.find('[data-testid="questions-answered"] [data-testid="question"]')
      expect(answered.find('p').text()).toBe('Answered summary')
      expect(answered.find('[data-testid="mark-answered"]').exists()).toBe(false)
    })
  })

  it('names the deck of slides from a deck shown before a switch', async () => {
    const decks = [{ id: 'D1', title: 'Week 1' }, { id: 'D2', title: 'Week 2' }]
    const Host = defineComponent({
      props: { questions: { type: Array as PropType<FeedbackEvent[]>, required: true } },
      setup(props) {
        provideSlideDecks('D2', decks)
        return () => h(QuestionList, { questions: props.questions, summaries: { G: null }, now: NOW })
      },
    })
    const wrapper = await mountSuspended(Host, { props: { questions: [
      question('Earlier deck', 'useful', { questionGroupId: 'G', deckId: 'D1', slideIndex: 2 }),
      question('Same number, shown deck', 'useful', { questionGroupId: 'G', deckId: 'D2', slideIndex: 2 }),
      question('Alone', 'useful', { deckId: 'D1', slideIndex: 0 }),
    ] } })
    expect(wrapper.find('[data-count="2"]').text()).toContain('slide 3 · Week 1, slide 3')
    expect(wrapper.find('[data-count="1"]').text()).toContain('Week 1, slide 1')
  })
})
