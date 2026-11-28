import { beforeEach, describe, expect, inject, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { makePdf } from '../fixtures/makePdf'
import { clearMockRequests, MOCK_FAIL, MOCK_GARBAGE, mockRequests } from '../fixtures/openRouterMock'
import { upload, world } from '../fixtures/decks'

describe('deck topics', async () => {
  await setupE2e({ ai: true })
  const mockUrl = inject('openRouterMockUrl')
  const topicRequests = async () => (await mockRequests(mockUrl)).filter(r => r.response_format?.json_schema?.name === 'deck_topic')
  beforeEach(async () => {
    await resetDb()
    await clearMockRequests(mockUrl)
  })

  it('analyses the slide text on upload and returns the topic', async () => {
    const { owner, course } = await world()
    const pdf = await makePdf(3, { texts: ['Ray tracing basics', 'Shadows', 'Reflections'] })
    const res = await upload(owner, course.id, pdf, 'Week 2.pdf')
    expect(res.status).toBe(201)
    expect(res.body.topic.status).toBe('ready')
    expect(res.body.topic.summary).toContain('Ray tracing basics')
    // Trimmed and de-duplicated.
    expect(res.body.topic.keywords[0]).toBe('Mock')
    expect(res.body.topic.keywords.filter((k: string) => k === 'Mock')).toHaveLength(1)

    const request = (await mockRequests(mockUrl)).find(r => r.response_format?.json_schema?.name === 'deck_topic')
    expect(request!.authorization).toBe('Bearer test-key')
    expect(request!.model).toBe('anthropic/claude-haiku-5.5')
    const prompt = request!.messages.find(m => m.role === 'user')!.content
    expect(prompt).toContain('Course: Graphics')
    expect(prompt).toContain('Deck: Week 2')
    expect(prompt).toContain('--- Slide 3 ---')
    expect(prompt).toContain('Reflections')

    // Persisted and listed.
    const list = await owner.get(`/api/courses/${course.id}/decks`)
    expect(list.body[0].topic).toEqual(res.body.topic)
  })

  it('keeps the deck when the analysis fails and can retry it', async () => {
    const { owner, student, course } = await world()
    const failed = await upload(owner, course.id, await makePdf(2, { texts: [MOCK_FAIL] }))
    expect(failed.status).toBe(201)
    expect(failed.body.topic).toEqual({ status: 'failed', summary: null, keywords: [], outdated: false })

    const garbage = await upload(owner, course.id, await makePdf(1, { texts: [MOCK_GARBAGE] }))
    expect(garbage.body.topic.status).toBe('failed')

    expect((await student.post(`/api/decks/${failed.body.id}/topic`)).status).toBe(403)
    // Still failing: the stored file is analysed again.
    const retried = await owner.post(`/api/decks/${failed.body.id}/topic`)
    expect(retried.status).toBe(200)
    expect(retried.body.topic.status).toBe('failed')
    expect(await topicRequests()).toHaveLength(3)
  })

  it('reports PDFs without text', async () => {
    const { owner, course } = await world()
    // makePdf always draws the page number and "Slide i of n": below the threshold for one page.
    const res = await upload(owner, course.id, await makePdf(1))
    expect(res.body.topic.status).toBe('no_text')
    expect(res.body.proofread.status).toBe('pending')
    expect(await topicRequests()).toHaveLength(0)
  })
})
