import { describe, expect, it } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import type { DeckInfo, DeckTopic as Topic } from '#shared/types/domain'
import DeckTopic from '~/components/slides/DeckTopic.vue'

const deck = (topic: Omit<Topic, 'outdated'> & { outdated?: boolean }): DeckInfo => ({
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  title: 'Week 1',
  pageCount: 3,
  sizeBytes: 1000,
  topic: { outdated: false, ...topic },
  proofread: { status: 'ready', typos: 0, contentNotes: 0, current: true },
  revision: 1,
  used: false,
  createdAt: '2026-01-01T00:00:00.000Z',
})

describe('DeckTopic', () => {
  it('shows the summary and keywords when analysed', async () => {
    const wrapper = await mountSuspended(DeckTopic, {
      props: { deck: deck({ status: 'ready', summary: 'Binary search trees and balancing.', keywords: ['BST', 'AVL'] }) },
    })
    expect(wrapper.find('[data-testid="deck-topic-summary"]').text()).toContain('Binary search trees and balancing.')
    expect(wrapper.text()).toContain('BST')
    expect(wrapper.text()).toContain('AVL')
    expect(wrapper.find('[data-testid="deck-topic-analyse"]').exists()).toBe(false)
  })

  it('explains slides without text, without a retry button', async () => {
    const wrapper = await mountSuspended(DeckTopic, { props: { deck: deck({ status: 'no_text', summary: null, keywords: [] }) } })
    expect(wrapper.text()).toContain('No text found')
    expect(wrapper.find('[data-testid="deck-topic-analyse"]').exists()).toBe(false)
  })

  it('retries a failed analysis and emits the updated deck', async () => {
    const analysed = deck({ status: 'ready', summary: 'Now analysed.', keywords: [] })
    registerEndpoint(`/api/decks/${analysed.id}/topic`, { method: 'POST', handler: () => analysed })
    const wrapper = await mountSuspended(DeckTopic, { props: { deck: deck({ status: 'failed', summary: null, keywords: [] }) } })
    expect(wrapper.text()).toContain('The topic analysis failed.')
    await wrapper.find('[data-testid="deck-topic-analyse"]').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('updated')?.[0]).toEqual([analysed])
  })

  it('offers to re-analyse a topic analysed for an earlier version', async () => {
    const outdated = deck({ status: 'ready', summary: 'Old summary.', keywords: [], outdated: true })
    const fresh = deck({ status: 'ready', summary: 'New summary.', keywords: [] })
    registerEndpoint(`/api/decks/${outdated.id}/topic`, { method: 'POST', handler: () => fresh })
    const wrapper = await mountSuspended(DeckTopic, { props: { deck: outdated } })
    expect(wrapper.find('[data-testid="deck-topic-outdated"]').text()).toContain('Analysed for an earlier version')
    await wrapper.find('[data-testid="deck-topic-analyse"]').trigger('click')
    await flushPromises()
    expect(wrapper.emitted('updated')?.[0]).toEqual([fresh])
  })
})
