import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { world } from '../fixtures/decks'
import { login, uniqueName } from '../fixtures/users'
import type { Client } from '../fixtures/users'
import { clearMockRequests, MOCK_FAIL, mockRequests } from '../fixtures/openRouterMock'
import type { WsClient } from '../fixtures/ws'
import { wsClient } from '../fixtures/ws'
import { topics } from '../../shared/types/realtime'
import type { RealtimeMessageOf } from '../../shared/types/realtime'
import type { FeedbackEvent, FeedbackList } from '../../shared/types/domain'

type GroupUpdate = RealtimeMessageOf<'questionGroup.updated'>

/** A live lecture with three enrolled students and the lecturer subscribed to its feedback. */
async function setup(open: WsClient[]) {
  const w = await world()
  const lecture = (await w.owner.post(`/api/courses/${w.course.id}/lectures`, { title: 'Functional programming' })).body
  const students: Client[] = [w.student]
  for (let i = 0; i < 2; i++) {
    const student = await login(uniqueName('stu'), 'student')
    await student.post('/api/courses/join', { code: w.course.joinCode })
    students.push(student)
  }
  const ws = await wsClient(w.ownerCookie)
  open.push(ws)
  await ws.subscribe(topics.lectureFeedback(lecture.id))

  /** Sends a question and waits until it is grouped. */
  async function ask(text: string, student = 0): Promise<{ event: FeedbackEvent, group: GroupUpdate }> {
    const event = (await students[student]!.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text })).body.event
    for (;;) {
      const group = await ws.waitFor('questionGroup.updated')
      if (group.eventIds.includes(event.id)) return { event, group }
    }
  }
  const list = async () => (await w.owner.get(`/api/lectures/${lecture.id}/feedback`)).body as FeedbackList
  return { ...w, lecture, students, ws, ask, list }
}

describe('question groups (AI)', async () => {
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

  it('groups similar questions under an AI summary and keeps different ones apart', async () => {
    const { ask, list } = await setup(open)
    const first = await ask('What exactly is a monad?', 0)
    // The first question of a lecture needs no grouping request: there is nothing to compare with.
    expect(first.group).toMatchObject({ group: { summary: null }, eventIds: [first.event.id] })
    expect((await mockRequests(mockUrl)).filter(r => r.response_format?.json_schema?.name === 'question_grouping')).toHaveLength(0)

    const second = await ask('I do not get the monad thing', 1)
    expect(second.group).toMatchObject({
      group: { id: first.group.group.id, summary: 'Summary of 2 questions about monad' },
      eventIds: [first.event.id, second.event.id],
    })
    const other = await ask('Why does Haskell use lazy evaluation?', 2)
    expect(other.group.group.id).not.toBe(first.group.group.id)

    const state = await list()
    expect(state.groups).toEqual(expect.arrayContaining([
      { id: first.group.group.id, summary: 'Summary of 2 questions about monad' },
      { id: other.group.group.id, summary: null },
    ]))
    expect(state.events.find(e => e.id === second.event.id)!.questionGroupId).toBe(first.group.group.id)

    // The prompt carries the open groups (with their questions) and the new question.
    const grouping = (await mockRequests(mockUrl)).filter(r => r.response_format?.json_schema?.name === 'question_grouping')
    const prompt = grouping.at(-1)!.messages.find(m => m.role === 'user')!.content
    expect(prompt).toContain('<group id="G')
    expect(prompt).toContain('<question>What exactly is a monad?</question>')
    expect(prompt).toContain('New question:\n<question>Why does Haskell use lazy evaluation?</question>')
  })

  it('only groups questions of the same category, low-value ones too, but never spam', async () => {
    const { ask, students, lecture, ws, list } = await setup(open)
    const content = await ask('How does registration of monad instances work?', 0)
    // "exam" → administrative: compared with administrative groups only (none yet), although the
    // mock would match the shared word "registration".
    const admin = await ask('When is the exam registration deadline?', 1)
    expect(admin.group.group.id).not.toBe(content.group.group.id)
    expect((await mockRequests(mockUrl)).filter(r => r.response_format?.json_schema?.name === 'question_grouping')).toHaveLength(0)

    // "pizza" → low value: grouped and summarised among the low-value questions.
    const pizza = await ask('Pizza after class?', 0)
    const pizzaAgain = await ask('Who orders pizza later?', 1)
    expect(pizzaAgain.group).toMatchObject({
      group: { id: pizza.group.group.id, summary: 'Summary of 2 questions about pizza' },
      eventIds: [pizza.event.id, pizzaAgain.event.id],
    })
    expect((await list()).events.filter(e => e.questionGroupId === pizza.group.group.id).map(e => e.moderation)).toEqual(['low_value', 'low_value'])

    for (const [i, text] of ['lol meme pizza', 'lol meme pizza again'].entries()) {
      const sent = (await students[i + 1]!.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text })).body.event
      let moderated
      do moderated = await ws.waitFor('question.moderated')
      while (moderated.eventId !== sent.id)
    }
    await new Promise(resolve => setTimeout(resolve, 300))
    const spam = (await list()).events.filter(e => e.text?.startsWith('lol meme'))
    expect(spam.map(e => [e.moderation, e.questionGroupId])).toEqual([['spam', null], ['spam', null]])
    expect(ws.frames.filter(f => f.kind === 'event' && f.message.type === 'questionGroup.updated'
      && spam.some(e => f.message.type === 'questionGroup.updated' && f.message.eventIds.includes(e.id)))).toHaveLength(0)
  })

  it('answering a group answers all its questions; later similar questions start an open group', async () => {
    const { owner, lecture, ws, ask, list } = await setup(open)
    const a = await ask('Explain the monad laws', 0)
    const b = await ask('monad laws again?', 1)
    const res = await owner.patch(`/api/lectures/${lecture.id}/questions/${a.event.id}`, { answered: true, wholeGroup: true })
    expect(res.status).toBe(200)
    const answered = [await ws.waitFor('question.answered'), await ws.waitFor('question.answered')]
    expect(answered.map(m => m.eventId).sort()).toEqual([a.event.id, b.event.id].sort())

    const late = await ask('Still confused about monad laws', 2)
    expect(late.group.group.id).not.toBe(a.group.group.id)
    expect(late.group.eventIds).toEqual([late.event.id])
    const events = (await list()).events
    expect(events.filter(e => e.questionGroupId === a.group.group.id).every(e => e.answeredAt)).toBe(true)
  })

  it('moderates a whole group, and a single question moved alone leaves its group', async () => {
    const { owner, lecture, ws, ask, list } = await setup(open)
    const a = await ask('Functor versus monad?', 0)
    const b = await ask('functor and monad difference', 1)
    const c = await ask('monad functor applicative', 2)
    const groupId = a.group.group.id
    expect(c.group.eventIds).toHaveLength(3)

    await owner.patch(`/api/lectures/${lecture.id}/questions/${a.event.id}`, { moderation: 'administrative', wholeGroup: true })
    const moved = [await ws.waitFor('question.moderated'), await ws.waitFor('question.moderated'), await ws.waitFor('question.moderated')]
    expect(new Set(moved.map(m => m.eventId))).toEqual(new Set([a.event.id, b.event.id, c.event.id]))
    expect((await list()).events.filter(e => e.questionGroupId === groupId)).toHaveLength(3)

    // Alone: b leaves the group (which is summarised again) and gets a group of its own.
    await owner.patch(`/api/lectures/${lecture.id}/questions/${b.event.id}`, { moderation: 'useful' })
    let remaining: GroupUpdate
    do remaining = await ws.waitFor('questionGroup.updated')
    while (remaining.group.id !== groupId || remaining.group.summary === null)
    expect(remaining).toMatchObject({ eventIds: [a.event.id, c.event.id], group: { summary: 'Resummary of 2 questions' } })
    await expect.poll(async () => (await list()).events.find(e => e.id === b.event.id)!.questionGroupId).not.toBeNull()
    expect((await list()).events.find(e => e.id === b.event.id)!.questionGroupId).not.toBe(groupId)
  })

  it('splits a question out of its group', async () => {
    const { owner, student, lecture, ws, ask, list } = await setup(open)
    const a = await ask('Recursion with monad', 0)
    const b = await ask('monad recursion step by step', 1)
    const c = await ask('monad recursion base case', 2)
    const groupId = a.group.group.id
    expect(c.group.eventIds).toHaveLength(3)

    expect((await student.post(`/api/lectures/${lecture.id}/questions/${b.event.id}/split`)).status).toBe(403)
    const res = await owner.post(`/api/lectures/${lecture.id}/questions/${b.event.id}/split`)
    expect(res.status).toBe(200)
    const own = await ws.waitFor('questionGroup.updated')
    expect(own.eventIds).toEqual([b.event.id])
    expect(own.group.id).not.toBe(groupId)
    let rest: GroupUpdate
    do rest = await ws.waitFor('questionGroup.updated')
    while (rest.group.summary === null)
    expect(rest).toMatchObject({ group: { id: groupId, summary: 'Resummary of 2 questions' }, eventIds: [a.event.id, c.event.id] })

    // A question alone in its group cannot be split.
    const again = await owner.post(`/api/lectures/${lecture.id}/questions/${b.event.id}/split`)
    expect(again.status).toBe(409)
    expect(again.body.data.code).toBe('not_grouped')
    expect((await list()).events.find(e => e.id === b.event.id)!.questionGroupId).toBe(own.group.id)
  })

  it('falls back to word overlap when the grouping request fails', async () => {
    const { ask } = await setup(open)
    const a = await ask('What is a monad transformer stack?', 0)
    // MOCK_FAIL makes both moderation (→ useful) and grouping fail; the question still matches by its words.
    const b = await ask(`monad transformer stack ${MOCK_FAIL}`, 1)
    expect(b.group).toMatchObject({ group: { id: a.group.group.id, summary: null } })
    const unrelated = await ask(`Explain tail calls ${MOCK_FAIL}`, 2)
    expect(unrelated.group.group.id).not.toBe(a.group.group.id)
  })
})

describe('question groups (no AI)', async () => {
  await setupE2e()
  const open: WsClient[] = []
  beforeEach(() => resetDb())
  afterEach(() => {
    for (const ws of open.splice(0)) ws.close()
  })

  it('groups near-identical questions by their words', async () => {
    const { ask, list } = await setup(open)
    const a = await ask('Can you repeat the definition of a basis?', 0)
    const b = await ask('definition of basis again please', 1)
    const c = await ask('What is the dimension of a vector space?', 2)
    expect(b.group.group.id).toBe(a.group.group.id)
    expect(c.group.group.id).not.toBe(a.group.group.id)
    const state = await list()
    expect(state.groups.find(g => g.id === a.group.group.id)!.summary).toBeNull()
  })
})
