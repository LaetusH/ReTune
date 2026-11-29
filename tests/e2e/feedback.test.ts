import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { client, createSession, login, uniqueName } from '../fixtures/users'
import type { WsClient } from '../fixtures/ws'
import { wsClient } from '../fixtures/ws'
import { upload } from '../fixtures/decks'
import { makePdf } from '../fixtures/makePdf'

async function liveLecture() {
  const ownerCookie = await createSession(uniqueName('own'), 'lecturer')
  const owner = client(ownerCookie)
  const student = await login(uniqueName('stu'), 'student')
  const course = (await owner.post('/api/courses', { title: 'Signals' })).body
  await student.post('/api/courses/join', { code: course.joinCode })
  const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body
  return { owner, ownerCookie, student, course, lecture }
}

describe('feedback', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  it('an enrolled student sends a signal; the server stamps the slide index', async () => {
    const { student, lecture } = await liveLecture()
    const res = await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast', text: 'ignored' })
    expect(res.status).toBe(201)
    expect(res.body.cooldown).toBe(20)
    expect(res.body.event).toMatchObject({ type: 'too_fast', slideIndex: 0, text: null, answeredAt: null })
  })

  it('a question or "Need an example" can refer to a slide shown earlier, not to a later one', async () => {
    const { owner, student, course, lecture } = await liveLecture()
    const deck = (await upload(owner, course.id, await makePdf(5))).body
    await owner.patch(`/api/lectures/${lecture.id}`, { deckId: deck.id })
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 3 })
    const url = `/api/lectures/${lecture.id}/feedback`

    const q = await student.post(url, { type: 'question', text: 'Back there?', slideIndex: 1 })
    expect(q.status).toBe(201)
    expect(q.body.event).toMatchObject({ type: 'question', slideIndex: 1 })
    // The current slide itself is fine too; a slide not shown yet is not.
    expect((await student.post(url, { type: 'question', text: 'Here?', slideIndex: 3 })).body.event.slideIndex).toBe(3)
    const later = await student.post(url, { type: 'need_example', slideIndex: 4 })
    expect(later.status).toBe(400)
    expect(later.body.data.issues).toEqual([{ path: 'slideIndex', key: 'validation.slide.index' }])
    // Rejected before the cooldown: the request can be sent again right away.
    expect((await student.post(url, { type: 'need_example', slideIndex: 0 })).body.event.slideIndex).toBe(0)
    // Pace signals ignore it and keep the current slide.
    expect((await student.post(url, { type: 'too_fast', slideIndex: 0 })).body.event.slideIndex).toBe(3)
  })

  it('enforces a 20 s cooldown per signal type', async () => {
    const { student, lecture } = await liveLecture()
    expect((await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_slow' })).status).toBe(201)
    const again = await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_slow' })
    expect(again.status).toBe(429)
    expect(again.body.data).toMatchObject({ code: 'rate_limited' })
    expect(again.body.data.retryAfter).toBeGreaterThan(0)
    expect(again.body.data.retryAfter).toBeLessThanOrEqual(20)
    // Other types are independent.
    expect((await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'need_example' })).status).toBe(201)
  })

  it('without an API key, "Need an example" tells the student and goes to the lecturer right away', async () => {
    const { owner, student, lecture } = await liveLecture()
    const event = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'need_example' })).body.event
    expect(event.example).toEqual({ status: 'escalated', text: null, title: null, concept: null, source: null, reason: 'ai_unavailable', lecturerRequestedAt: null })
    expect((await student.get(`/api/lectures/${lecture.id}/examples/${event.id}`)).body).toEqual({ eventId: event.id, example: event.example })
    const listed = (await owner.get(`/api/lectures/${lecture.id}/feedback`)).body.events
    expect(listed).toMatchObject([{ id: event.id, type: 'need_example', example: { status: 'escalated', reason: 'ai_unavailable' } }])
    // Questions are not affected.
    const q = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: 'Why?' })).body.event
    expect(q.example).toBeNull()
  })

  it('limits questions to 3 per minute', async () => {
    const { student, lecture } = await liveLecture()
    for (let i = 0; i < 3; i++) {
      expect((await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: `Q${i}` })).status).toBe(201)
    }
    expect((await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: 'Q4' })).status).toBe(429)
  })

  it('without AI, questions count as useful right away', async () => {
    const { owner, student, lecture } = await liveLecture()
    const q = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: 'lol meme' })).body.event
    expect(q).toMatchObject({ moderation: 'useful', moderationSource: 'fallback', moderationReason: null })
    const signal = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })).body.event
    expect(signal.moderation).toBeNull()
    // The lecturer can still move it; an empty update is rejected.
    const moved = await owner.patch(`/api/lectures/${lecture.id}/questions/${q.id}`, { moderation: 'spam' })
    expect(moved.body).toMatchObject({ moderation: 'spam', moderationSource: 'lecturer' })
    expect((await owner.patch(`/api/lectures/${lecture.id}/questions/${q.id}`, {})).status).toBe(400)
  })

  it('validates question text', async () => {
    const { student, lecture } = await liveLecture()
    const res = await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: '  ' })
    expect(res.status).toBe(400)
    expect(res.body.data.issues).toEqual([{ path: 'text', key: 'validation.question.required' }])
  })

  it('only accepts feedback while the lecture is live', async () => {
    const { owner, student, lecture } = await liveLecture()
    await owner.post(`/api/lectures/${lecture.id}/end`)
    const res = await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })
    expect(res.status).toBe(409)
    expect(res.body.data.code).toBe('not_live')
  })

  it('only enrolled students can send feedback', async () => {
    const { owner, lecture } = await liveLecture()
    const outsider = await login(uniqueName('out'), 'student')
    expect((await outsider.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })).status).toBe(403)
    // The owner presents; they do not send feedback.
    expect((await owner.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })).status).toBe(403)
  })

  it('the owner lists feedback (with since=) and marks questions answered', async () => {
    const { owner, student, lecture } = await liveLecture()
    await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })
    const question = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: 'What is O(n)?' })).body.event

    const list = await owner.get(`/api/lectures/${lecture.id}/feedback`)
    expect(list.status).toBe(200)
    expect(list.body.enrolled).toBe(1)
    expect(list.body.events.map((e: { type: string }) => e.type)).toEqual(['too_fast', 'question'])

    const since = await owner.get(`/api/lectures/${lecture.id}/feedback?since=${encodeURIComponent(question.createdAt)}`)
    expect(since.body.events.map((e: { id: string }) => e.id)).toEqual([question.id])
    expect((await owner.get(`/api/lectures/${lecture.id}/feedback?since=yesterday`)).status).toBe(400)

    const answered = await owner.patch(`/api/lectures/${lecture.id}/questions/${question.id}`, { answered: true })
    expect(answered.status).toBe(200)
    expect(answered.body.answeredAt).not.toBeNull()
  })

  it('students cannot read the feedback stream or answer questions', async () => {
    const { student, lecture } = await liveLecture()
    const q = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: 'Hm?' })).body.event
    expect((await student.get(`/api/lectures/${lecture.id}/feedback`)).status).toBe(403)
    expect((await student.patch(`/api/lectures/${lecture.id}/questions/${q.id}`, { answered: true })).status).toBe(403)
  })

  it('answering a non-question returns 404', async () => {
    const { owner, student, lecture } = await liveLecture()
    const signal = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })).body.event
    expect((await owner.patch(`/api/lectures/${lecture.id}/questions/${signal.id}`, { answered: true })).status).toBe(404)
  })
})

describe('feedback over websocket', async () => {
  await setupE2e()
  beforeEach(() => resetDb())
  const open: WsClient[] = []
  afterEach(() => {
    for (const ws of open.splice(0)) ws.close()
  })

  it('the lecturer receives feedback.created after a student posts, and question.answered', async () => {
    const { owner, ownerCookie, student, lecture } = await liveLecture()
    const ws = await wsClient(ownerCookie)
    open.push(ws)
    expect(await ws.subscribe(`lecture:${lecture.id}:feedback`)).toMatchObject({ kind: 'subscribed' })

    await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'need_example' })
    const created = await ws.waitFor('feedback.created')
    expect(created).toMatchObject({ lectureId: lecture.id, event: { type: 'need_example', slideIndex: 0 } })

    const q = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: 'Why?' })).body.event
    await ws.waitFor('feedback.created')
    await owner.patch(`/api/lectures/${lecture.id}/questions/${q.id}`, { answered: true })
    expect(await ws.waitFor('question.answered')).toMatchObject({ eventId: q.id })
  })
})
