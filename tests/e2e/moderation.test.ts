import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { upload, world } from '../fixtures/decks'
import { makePdf } from '../fixtures/makePdf'
import { clearMockRequests, MOCK_CUTOFF_ONCE, MOCK_FAIL, MOCK_SLOW, MOCK_SLOW_MS, mockRequests } from '../fixtures/openRouterMock'
import type { WsClient } from '../fixtures/ws'
import { wsClient } from '../fixtures/ws'
import { topics } from '../../shared/types/realtime'

describe('question moderation', async () => {
  await setupE2e({ ai: true })
  const mockUrl = inject('openRouterMockUrl')
  const open: WsClient[] = []
  beforeEach(async () => {
    await resetDb()
    await clearMockRequests(mockUrl)
  })
  afterEach(() => {
    for (const ws of open.splice(0)) ws.close()
  })

  /** Live lecture presenting an analysed deck, on slide 2, with the lecturer subscribed to feedback. */
  async function presenting() {
    const w = await world()
    const deck = (await upload(w.owner, w.course.id, await makePdf(3, { texts: ['Ray tracing basics'] }), 'Week 2.pdf')).body
    const lecture = (await w.owner.post(`/api/courses/${w.course.id}/lectures`, { deckId: deck.id, title: 'Rendering' })).body
    await w.owner.put(`/api/lectures/${lecture.id}/slide`, { index: 1 })
    const ws = await wsClient(w.ownerCookie)
    open.push(ws)
    await ws.subscribe(topics.lectureFeedback(lecture.id))
    await clearMockRequests(mockUrl)
    const ask = async (text: string) => (await w.student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text })).body.event
    return { ...w, deck, lecture, ws, ask }
  }

  it('stores questions as pending and publishes the AI category', async () => {
    const { owner, lecture, ws, ask } = await presenting()
    const useful = await ask('Why do we need shadow rays?')
    expect(useful.moderation).toBe('pending')
    expect(await ws.waitFor('question.moderated')).toMatchObject({
      eventId: useful.id,
      moderation: 'useful',
      moderationSource: 'ai',
      moderationReason: 'Question about the lecture',
    })

    const spam = await ask('lol meme')
    expect(await ws.waitFor('question.moderated')).toMatchObject({ eventId: spam.id, moderation: 'spam', moderationReason: 'Meme' })
    const offTopic = await ask('Pizza after class?')
    expect(await ws.waitFor('question.moderated')).toMatchObject({ eventId: offTopic.id, moderation: 'low_value' })

    const list = (await owner.get(`/api/lectures/${lecture.id}/feedback`)).body.events
    expect(list.map((e: { moderation: string }) => e.moderation)).toEqual(['useful', 'spam', 'low_value'])
  })

  it('classifies organisational questions as administrative', async () => {
    const { ws, ask } = await presenting()
    const organisational = await ask('When is the exam?')
    expect(await ws.waitFor('question.moderated')).toMatchObject({ eventId: organisational.id, moderation: 'administrative', moderationSource: 'ai' })
  })

  it('gives the classifier the course, lecture, slide topic and slide', async () => {
    const { ws, ask } = await presenting()
    await ask('Why do we need shadow rays?')
    await ws.waitFor('question.moderated')
    const [request] = await mockRequests(mockUrl)
    expect(request!.response_format?.json_schema?.name).toBe('question_moderation')
    const prompt = request!.messages.find(m => m.role === 'user')!.content
    expect(prompt).toContain('Course: Graphics')
    expect(prompt).toContain('Lecture: Rendering')
    expect(prompt).toContain('Slides: Week 2')
    expect(prompt).toContain('Slide topic: Slides about')
    expect(prompt).toContain('Ray tracing basics')
    expect(prompt).toContain('Sent on slide 2 of 3')
    expect(prompt).toContain('<question>Why do we need shadow rays?</question>')
  })

  it('falls back to useful when the AI fails twice', async () => {
    const { ws, ask } = await presenting()
    const q = await ask(`${MOCK_FAIL} what?`)
    expect(await ws.waitFor('question.moderated')).toMatchObject({ eventId: q.id, moderation: 'useful', moderationSource: 'fallback' })
    expect((await mockRequests(mockUrl)).filter(r => r.response_format?.json_schema?.name === 'question_moderation')).toHaveLength(2)
  })

  it('retries a reply cut off by the token limit instead of showing the question as useful', async () => {
    const { ws, ask } = await presenting()
    const q = await ask(`lol meme ${MOCK_CUTOFF_ONCE}`)
    expect(await ws.waitFor('question.moderated')).toMatchObject({ eventId: q.id, moderation: 'spam', moderationSource: 'ai' })
    const requests = (await mockRequests(mockUrl)).filter(r => r.response_format?.json_schema?.name === 'question_moderation')
    expect(requests).toHaveLength(2)
    // Room for hidden reasoning tokens.
    expect(requests[0]!.max_tokens).toBeGreaterThanOrEqual(1000)
  })

  it('the lecturer overrides in both directions; an override while pending wins', async () => {
    const { owner, student, lecture, ws, ask } = await presenting()
    const spam = await ask('lol meme')
    await ws.waitFor('question.moderated')

    const restored = await owner.patch(`/api/lectures/${lecture.id}/questions/${spam.id}`, { moderation: 'useful' })
    expect(restored.body).toMatchObject({ moderation: 'useful', moderationSource: 'lecturer', moderationReason: null })
    expect(await ws.waitFor('question.moderated')).toMatchObject({ eventId: spam.id, moderation: 'useful', moderationSource: 'lecturer' })
    expect((await owner.patch(`/api/lectures/${lecture.id}/questions/${spam.id}`, { moderation: 'spam' })).body.moderation).toBe('spam')
    await ws.waitFor('question.moderated')
    expect((await student.patch(`/api/lectures/${lecture.id}/questions/${spam.id}`, { moderation: 'useful' })).status).toBe(403)

    const slow = await ask(`${MOCK_SLOW} lol`)
    await owner.patch(`/api/lectures/${lecture.id}/questions/${slow.id}`, { moderation: 'low_value' })
    expect(await ws.waitFor('question.moderated')).toMatchObject({ eventId: slow.id, moderation: 'low_value', moderationSource: 'lecturer' })
    // The AI answer ("spam") arrives later and is dropped.
    await new Promise(resolve => setTimeout(resolve, MOCK_SLOW_MS + 500))
    const row = (await owner.get(`/api/lectures/${lecture.id}/feedback`)).body.events.find((e: { id: string }) => e.id === slow.id)
    expect(row).toMatchObject({ moderation: 'low_value', moderationSource: 'lecturer' })
    const pushes = ws.frames.filter(f => f.kind === 'event' && f.message.type === 'question.moderated' && f.message.eventId === slow.id)
    expect(pushes).toHaveLength(1)
  })

  it('signals are not moderated', async () => {
    const { student, lecture } = await presenting()
    const signal = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })).body.event
    expect(signal).toMatchObject({ moderation: null, moderationSource: null })
    expect(await mockRequests(mockUrl)).toHaveLength(0)
  })
})
