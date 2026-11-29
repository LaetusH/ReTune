import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ExampleCard from '~/components/feedback/ExampleCard.vue'
import ExampleRequests from '~/components/feedback/ExampleRequests.vue'
import type { FeedbackEvent, FeedbackExample } from '#shared/types/domain'

describe('ExampleCard', () => {
  it('shows a lookup in progress', async () => {
    const wrapper = await mountSuspended(ExampleCard, { props: { example: { status: 'pending', text: null, title: null, concept: null, source: null, reason: null, lecturerRequestedAt: null } } })
    expect(wrapper.text()).toContain('Looking for an example')
  })

  it('shows an AI-generated example with its slide source and a disclaimer', async () => {
    const example: FeedbackExample = {
      status: 'ready',
      text: 'Inserting 5, 3, 8 makes 5 the root.',
      title: 'Building a search tree',
      concept: 'Binary search trees',
      source: { kind: 'current_slide', title: 'Week 3', slide: 2, url: null },
      reason: null,
      lecturerRequestedAt: null,
    }
    const wrapper = await mountSuspended(ExampleCard, { props: { example } })
    expect(wrapper.text()).toContain('AI-generated example')
    expect(wrapper.find('[data-testid="example-text"]').text()).toBe('Inserting 5, 3, 8 makes 5 the root.')
    expect(wrapper.find('[data-testid="example-title"]').text()).toBe('Building a search tree')
    expect(wrapper.find('[data-testid="example-concept"]').text()).toBe('Example for: Binary search trees')
    expect(wrapper.find('[data-testid="example-source"]').text()).toBe('Current slide: Week 3, slide 2')
    expect(wrapper.text()).toContain('second AI')
    expect(wrapper.text()).toContain('can still be wrong')
  })

  it('renders model output as text, never as HTML', async () => {
    const wrapper = await mountSuspended(ExampleCard, {
      props: { example: { status: 'ready', text: '<img src=x onerror=alert(1)><b>bold</b>', title: null, concept: null, source: { kind: 'web', title: '<i>T</i>', slide: null, url: 'https://en.wikipedia.org/wiki/T' }, reason: null, lecturerRequestedAt: null } },
    })
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('[data-testid="example-text"] b').exists()).toBe(false)
    expect(wrapper.find('[data-testid="example-text"]').text()).toContain('<b>bold</b>')
  })

  it('links web sources safely, and never javascript: URLs', async () => {
    const web = await mountSuspended(ExampleCard, {
      props: { example: { status: 'ready', text: 'A leaf…', title: null, concept: null, source: { kind: 'web', title: 'Photosynthesis', slide: null, url: 'https://en.wikipedia.org/wiki/Photosynthesis' }, reason: null, lecturerRequestedAt: null } },
    })
    const link = web.find('[data-testid="example-source-link"]')
    expect(link.attributes('href')).toBe('https://en.wikipedia.org/wiki/Photosynthesis')
    expect(link.attributes('rel')).toBe('noopener noreferrer nofollow')
    expect(link.attributes('target')).toBe('_blank')
    expect(web.find('[data-testid="example-source"]').text()).toBe('Wikipedia: Photosynthesis')

    const evil = await mountSuspended(ExampleCard, {
      props: { example: { status: 'ready', text: 'x', title: null, concept: null, source: { kind: 'link', title: 'Evil', slide: null, url: 'javascript:alert(1)' }, reason: null, lecturerRequestedAt: null } },
    })
    expect(evil.find('a').exists()).toBe(false)
    expect(evil.find('[data-testid="example-source"]').text()).toContain('Evil')
  })

  it('shows a missing API key or a failing AI as an error, and that the request was passed on', async () => {
    const noKey = await mountSuspended(ExampleCard, { props: { example: { status: 'escalated', text: null, title: null, concept: null, source: null, reason: 'ai_unavailable', lecturerRequestedAt: null } } })
    expect(noKey.find('[data-testid="example-error"]').text()).toContain('no AI service is configured')
    expect(noKey.text()).toContain('passed on to your lecturer')
    const failed = await mountSuspended(ExampleCard, { props: { example: { status: 'escalated', text: null, title: null, concept: null, source: null, reason: 'ai_failed', lecturerRequestedAt: null } } })
    expect(failed.find('[data-testid="example-error"]').text()).toContain('did not respond')
  })

  it('cites a nearby slide of the same lecture', async () => {
    const wrapper = await mountSuspended(ExampleCard, {
      props: { example: { status: 'ready', text: 'Max Schmitt, 22, …', title: null, concept: null, source: { kind: 'current_deck', title: 'VL5', slide: 22, url: null }, reason: null, lecturerRequestedAt: null } },
    })
    expect(wrapper.find('[data-testid="example-source"]').text()).toBe('This lecture\'s slides: VL5, slide 22')
  })

  it('tells the student the request went to the lecturer, or that the limit was reached', async () => {
    const escalated = await mountSuspended(ExampleCard, { props: { example: { status: 'escalated', text: null, title: null, concept: null, source: null, reason: null, lecturerRequestedAt: null } } })
    expect(escalated.text()).toContain('passed on to your lecturer')
    expect(escalated.find('[data-testid="example-error"]').exists()).toBe(false)
    const limited = await mountSuspended(ExampleCard, { props: { example: null } })
    expect(limited.text()).toContain('Your signal was sent')
    await limited.find('[data-testid="example-dismiss"]').trigger('click')
    expect(limited.emitted('dismiss')).toHaveLength(1)
  })
})

describe('ExampleRequests', () => {
  const NOW = Date.parse('2026-01-01T12:00:00.000Z')
  let n = 0
  function request(example: FeedbackExample, partial: Partial<FeedbackEvent> = {}): FeedbackEvent {
    n++
    return {
      id: `01ARZ3NDEKTSV4RRFFQ69G5E${String(n).padStart(2, '0')}`,
      userId: `u${n}`,
      type: 'need_example',
      deckId: 'D1',
      slideIndex: 3,
      text: null,
      answeredAt: null,
      moderation: null,
      moderationReason: null,
      moderationSource: null,
      example,
      questionGroupId: null,
      createdAt: new Date(NOW - 1000 * n).toISOString(),
      ...partial,
    }
  }
  const ready: FeedbackExample = { status: 'ready', text: 'Shared example', title: null, concept: null, source: { kind: 'course_deck', title: 'Week 1', slide: 4, url: null }, reason: null, lecturerRequestedAt: null }
  const escalated: FeedbackExample = { status: 'escalated', text: null, title: null, concept: null, source: null, reason: null, lecturerRequestedAt: null }

  it('lists escalated requests with their slide and emits answer', async () => {
    const open = request(escalated)
    const wrapper = await mountSuspended(ExampleRequests, { props: { examples: [open, request(escalated, { answeredAt: new Date(NOW).toISOString() })] } })
    const items = wrapper.findAll('[data-testid="example-request"]')
    expect(items).toHaveLength(1)
    expect(items[0]!.text()).toContain('slide 4')
    await items[0]!.find('[data-testid="mark-answered"]').trigger('click')
    expect(wrapper.emitted('answer')).toEqual([[open.id]])

    // The answered request is folded away until expanded.
    const toggle = wrapper.find('[data-testid="toggle-answered"]')
    expect(toggle.text()).toBe('Answered (1)')
    await toggle.trigger('click')
    const answered = wrapper.findAll('[data-testid="answered-requests"] [data-testid="example-request"]')
    expect(answered).toHaveLength(1)
    expect(answered[0]!.find('[data-testid="mark-answered"]').exists()).toBe(false)
  })

  it('groups requests passed on for the same slide, with the number of students', async () => {
    const newest = request(escalated)
    const older = request({ ...escalated, reason: 'ai_failed', lecturerRequestedAt: null })
    const otherSlide = request(escalated, { slideIndex: 1 })
    const wrapper = await mountSuspended(ExampleRequests, { props: { examples: [otherSlide, older, newest] } })
    const items = wrapper.findAll('[data-testid="example-request"]')
    expect(items).toHaveLength(2)
    // One compact row per slide: slide, students, reasons as badges.
    expect(items[0]!.find('[data-testid="example-request-slide"]').text()).toBe('slide 4')
    expect(items[0]!.find('[data-testid="example-request-students"]').text()).toBe('2 students')
    expect(items[0]!.find('[data-testid="example-request-reason"]').text()).toBe('AI service failed')
    expect(items[1]!.find('[data-testid="example-request-slide"]').text()).toBe('slide 2')
    expect(items[1]!.find('[data-testid="example-request-students"]').text()).toBe('1 student')
    expect(wrapper.find('[data-testid="example-requests-open"]').text()).toBe('2')
    // The long explanation is one hint for the section, not repeated per row.
    expect(wrapper.findAll('[data-testid="example-request"]').some(i => i.text().includes('well-supported'))).toBe(false)
    // One click answers the slide: the newest request stands for the group.
    await items[0]!.find('[data-testid="mark-answered"]').trigger('click')
    expect(wrapper.emitted('answer')).toEqual([[newest.id]])
  })

  it('shows generated examples once per slide with a count', async () => {
    const wrapper = await mountSuspended(ExampleRequests, { props: { examples: [request(ready), request(ready), request(escalated)] } })
    expect(wrapper.find('[data-testid="generated-examples"]').exists()).toBe(false)
    await wrapper.find('[data-testid="toggle-generated"]').trigger('click')
    const items = wrapper.findAll('[data-testid="generated-example"]')
    expect(items).toHaveLength(1)
    expect(items[0]!.text()).toContain('Shared example')
    expect(items[0]!.text()).toContain('Course slides: Week 1, slide 4')
    expect(items[0]!.text()).toContain('Shown to 2 students')
  })

  it('lists students who asked for an example after the AI one, with that example, on the slide of passed-on ones', async () => {
    const asked: FeedbackExample = { ...ready, title: 'Search tree from 5, 3, 8', lecturerRequestedAt: new Date(NOW).toISOString() }
    const first = request(asked, { userId: 'a' })
    const wrapper = await mountSuspended(ExampleRequests, {
      props: { examples: [first, request(asked, { userId: 'a' }), request(asked, { userId: 'b' }), request(escalated), request(ready)] },
    })
    const items = wrapper.findAll('[data-testid="example-request"]')
    expect(items).toHaveLength(1)
    expect(items[0]!.find('[data-testid="example-request-students"]').text()).toBe('3 students')
    expect(items[0]!.find('[data-testid="example-request-after-ai"]').text()).toBe('2 after AI example')
    expect(items[0]!.findAll('[data-testid="example-request-ai-example"]').map(p => p.text())).toEqual(['AI example they got: Search tree from 5, 3, 8'])
  })

  it('tells the lecturer when the AI was not available', async () => {
    const wrapper = await mountSuspended(ExampleRequests, { props: { examples: [request({ ...escalated, reason: 'ai_unavailable', lecturerRequestedAt: null })] } })
    expect(wrapper.find('[data-testid="example-request-reason"]').text()).toBe('AI not configured')
  })

  it('renders nothing without requests', async () => {
    const wrapper = await mountSuspended(ExampleRequests, { props: { examples: [] } })
    expect(wrapper.find('[data-testid="example-requests"]').exists()).toBe(false)
  })
})
