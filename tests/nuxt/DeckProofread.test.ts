import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import type { DeckInfo, DeckIssue, DeckProofread as Proofread } from '#shared/types/domain'
import DeckProofread from '~/components/slides/DeckProofread.vue'

let nextId = 0
const ID = () => `01ARZ3NDEKTSV4RRFFQ69G5F${String(nextId++).padStart(2, '0')}`

/** `current` defaults to what the server derives for an unchanged file. */
const deck = (proofread: Omit<Proofread, 'current'> & { current?: boolean }, extra: Partial<DeckInfo> = {}): DeckInfo => ({
  id: ID(),
  title: 'Week 1',
  pageCount: 3,
  sizeBytes: 1000,
  topic: { status: 'ready', summary: null, keywords: [], outdated: false },
  proofread: { current: ['pending', 'ready', 'no_text'].includes(proofread.status), ...proofread },
  revision: 1,
  used: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
})

const typo: DeckIssue = { id: 'T1', slideIndex: 0, kind: 'typo', excerpt: 'teh', suggestion: 'the', explanation: 'Spelling', ignored: false, ignoredInCourse: false }
const note: DeckIssue = { id: 'C1', slideIndex: 2, kind: 'content', excerpt: '2 + 2 = 5', suggestion: null, explanation: 'Wrong sum', ignored: false, ignoredInCourse: false }
const old: DeckIssue = { id: 'I1', slideIndex: 1, kind: 'typo', excerpt: 'Dijkstra', suggestion: 'Dijkstr', explanation: null, ignored: true, ignoredInCourse: true }

describe('DeckProofread', () => {
  it('shows that the check is running', async () => {
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: deck({ status: 'pending', typos: 0, contentNotes: 0 }) } })
    expect(wrapper.text()).toContain('Checking the slides for typos and mistakes')
    expect(wrapper.find('[data-testid="deck-proofread-check"]').exists()).toBe(false)
  })

  it('reports a clean deck, without a re-check while the slides are unchanged', async () => {
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: deck({ status: 'ready', typos: 0, contentNotes: 0 }) } })
    expect(wrapper.text()).toContain('No typos or obvious mistakes found.')
    expect(wrapper.find('[data-testid="deck-proofread-check"]').exists()).toBe(false)
  })

  it('offers a re-check once the slides changed since the check', async () => {
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: deck({ status: 'ready', typos: 0, contentNotes: 0, current: false }) } })
    expect(wrapper.find('[data-testid="deck-proofread-check"]').text()).toBe('Check again')
  })

  it('lists typos prominently, content notes separately and ignored ones on demand', async () => {
    const d = deck({ status: 'ready', typos: 1, contentNotes: 1 })
    registerEndpoint(`/api/decks/${d.id}/issues`, () => [typo, old, note])
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: d } })
    const toggle = wrapper.find('[data-testid="deck-proofread-toggle"]')
    expect(toggle.text()).toContain('1 typo to fix')
    expect(wrapper.find('[data-testid="deck-proofread-content"]').text()).toContain('1 content note')

    await toggle.trigger('click')
    await flushPromises()
    const issues = wrapper.findAll('[data-testid="deck-issue"]')
    expect(issues.map(i => i.attributes('data-kind'))).toEqual(['typo', 'content'])
    expect(issues[0]!.text()).toContain('Slide 1')
    expect(issues[0]!.find('[data-testid="deck-issue-suggestion"]').text()).toBe('the')
    expect(issues[1]!.text()).toContain('No simple replacement')
    expect(wrapper.find('[data-testid="deck-content-notes"]').text()).toContain('Possible content mistakes')
    expect(wrapper.text()).toContain('Upload corrected version')
    // Same file as checked: checking again would find nothing new.
    expect(wrapper.find('[data-testid="deck-proofread-check"]').exists()).toBe(false)

    await wrapper.find('[data-testid="deck-show-ignored"]').trigger('click')
    const ignored = wrapper.find('[data-testid="deck-issue"][data-ignored="true"]')
    expect(ignored.text()).toContain('Ignored in all decks')
    expect(ignored.find('[data-testid="deck-issue-restore"]').attributes('aria-label')).toBe('Report “Dijkstra” again in all decks of this course')
  })

  it('does not offer to replace slides that were shown in a lecture', async () => {
    const d = deck({ status: 'ready', typos: 1, contentNotes: 0 }, { used: true })
    registerEndpoint(`/api/decks/${d.id}/issues`, () => [typo])
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: d } })
    await wrapper.find('[data-testid="deck-proofread-toggle"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="deck-replace"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Upload the corrected PDF as a new deck instead.')
  })

  it('ignores an issue in all decks of the course and reloads the list', async () => {
    const d = deck({ status: 'ready', typos: 1, contentNotes: 0 })
    const updated = { ...d, proofread: { status: 'ready' as const, typos: 0, contentNotes: 0, current: true } }
    // The list is reloaded after a course-wide change (the e2e test checks the request body).
    let ignoredCourseWide = false
    registerEndpoint(`/api/decks/${d.id}/issues`, () => [{ ...typo, ignored: ignoredCourseWide, ignoredInCourse: ignoredCourseWide }])
    registerEndpoint(`/api/decks/${d.id}/issues/${typo.id}`, {
      method: 'PATCH',
      handler: () => {
        ignoredCourseWide = true
        return { issue: { ...typo, ignored: true, ignoredInCourse: true }, deck: updated }
      },
    })
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: d } })
    await wrapper.find('[data-testid="deck-proofread-toggle"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="deck-issue-ignore-course"]').trigger('click')
    // Two requests: the PATCH, then the reloaded list.
    await vi.waitFor(() => expect(wrapper.emitted('updated')?.[0]).toEqual([updated]))
    await flushPromises()
    expect(wrapper.text()).toContain('All issues are ignored.')
    await wrapper.find('[data-testid="deck-show-ignored"]').trigger('click')
    expect(wrapper.find('[data-ignored="true"]').text()).toContain('Ignored in all decks')
  })

  it('offers a check for decks that were never proofread', async () => {
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: deck({ status: 'unchecked', typos: 0, contentNotes: 0 }) } })
    expect(wrapper.text()).toContain('have not been proofread yet')
    expect(wrapper.find('[data-testid="deck-proofread-check"]').text()).toBe('Check slides')
  })

  it('ignores an issue and emits the updated counts', async () => {
    const d = deck({ status: 'ready', typos: 1, contentNotes: 0 })
    const updated = { ...d, proofread: { status: 'ready' as const, typos: 0, contentNotes: 0, current: true } }
    registerEndpoint(`/api/decks/${d.id}/issues`, () => [typo])
    registerEndpoint(`/api/decks/${d.id}/issues/${typo.id}`, { method: 'PATCH', handler: () => ({ issue: { ...typo, ignored: true }, deck: updated }) })
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: d } })
    await wrapper.find('[data-testid="deck-proofread-toggle"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="deck-issue-ignore"]').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('updated')?.[0]).toEqual([updated])
    expect(wrapper.text()).toContain('All issues are ignored.')
  })

  it('retries a failed check', async () => {
    const d = deck({ status: 'failed', typos: 0, contentNotes: 0 })
    const pending = { ...d, proofread: { status: 'pending' as const, typos: 0, contentNotes: 0, current: true } }
    registerEndpoint(`/api/decks/${d.id}/proofread`, { method: 'POST', handler: () => pending })
    const wrapper = await mountSuspended(DeckProofread, { props: { deck: d } })
    expect(wrapper.text()).toContain('The proofreading failed.')
    await wrapper.find('[data-testid="deck-proofread-check"]').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('updated')?.[0]).toEqual([pending])
  })
})
