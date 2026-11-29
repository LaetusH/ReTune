import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import type { Client } from '../fixtures/users'
import { client, createSession, uniqueName } from '../fixtures/users'
import { upload, world } from '../fixtures/decks'
import { makePdf } from '../fixtures/makePdf'
import { clearMockRequests, MOCK_FAIL, mockRequests } from '../fixtures/openRouterMock'
import { clearWikiRequests, WIKI_FAIL, wikiRequests } from '../fixtures/wikipediaMock'
import type { WsClient } from '../fixtures/ws'
import { wsClient } from '../fixtures/ws'
import { topics } from '../../shared/types/realtime'
import type { ExampleState, FeedbackExample } from '../../shared/types/domain'

describe('need an example', async () => {
  await setupE2e({ ai: true })
  const aiMock = inject('openRouterMockUrl')
  const wikiMock = inject('wikipediaMockUrl')
  const open: WsClient[] = []
  beforeEach(async () => {
    await resetDb()
    await clearMockRequests(aiMock)
    await clearWikiRequests(wikiMock)
  })
  afterEach(() => {
    for (const ws of open.splice(0)) ws.close()
  })

  /**
   * Live lecture presenting a deck "Week 2" (slide texts as given) on `slide` (0-based), plus
   * optional other decks of the course; the lecturer listens on the feedback topic.
   */
  async function presenting(texts: string[], slide: number, others: Array<{ title: string, texts: string[] }> = []) {
    const w = await world()
    for (const other of others) await upload(w.owner, w.course.id, await makePdf(other.texts.length, { texts: other.texts }), `${other.title}.pdf`)
    const deck = (await upload(w.owner, w.course.id, await makePdf(texts.length, { texts }), 'Week 2.pdf')).body
    const lecture = (await w.owner.post(`/api/courses/${w.course.id}/lectures`, { deckId: deck.id, title: 'Trees' })).body
    if (slide) await w.owner.put(`/api/lectures/${lecture.id}/slide`, { index: slide })
    const ws = await wsClient(w.ownerCookie)
    open.push(ws)
    await ws.subscribe(topics.lectureFeedback(lecture.id))
    await clearMockRequests(aiMock)
    return { ...w, deck, lecture, ws }
  }

  async function needExample(student: Client, lectureId: string) {
    const res = await student.post(`/api/lectures/${lectureId}/feedback`, { type: 'need_example' })
    expect(res.status).toBe(201)
    return res.body.event as { id: string, example: FeedbackExample | null }
  }

  /** Polls like the student page does, until the request is no longer pending. */
  async function settled(student: Client, lectureId: string, eventId: string): Promise<FeedbackExample | null> {
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      const res = await student.get<ExampleState>(`/api/lectures/${lectureId}/examples/${eventId}`)
      expect(res.status).toBe(200)
      if (res.body.example?.status !== 'pending') return res.body.example
      await new Promise(r => setTimeout(r, 200))
    }
    throw new Error('example still pending')
  }

  const schemaNames = async () => (await mockRequests(aiMock)).map(r => r.response_format?.json_schema?.name)

  it('an example for an earlier slide the student picked, not the current one', async () => {
    const texts = ['Binary search EXAMPLE: guessing 37 in 1 to 100 takes 7 halvings', 'Trees', 'Heaps', 'Graphs', 'Tries']
    const { student, lecture, ws } = await presenting(texts, 4)
    const res = await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'need_example', slideIndex: 0 })
    expect(res.status).toBe(201)
    expect(await ws.waitFor('feedback.created')).toMatchObject({ event: { type: 'need_example', slideIndex: 0 } })
    const example = await settled(student, lecture.id, res.body.event.id)
    expect(example).toMatchObject({ status: 'ready', source: { kind: 'current_slide', title: 'Week 2', slide: 1 } })
  })

  it('tier 1: an example from the current slide, reviewed against its text, cited with deck and slide', async () => {
    const { owner, student, lecture, ws } = await presenting(['Intro', 'Binary search EXAMPLE: guessing 37 in 1 to 100 takes 7 halvings'], 1)
    const event = await needExample(student, lecture.id)
    expect(event.example).toEqual({ status: 'pending', text: null, title: null, concept: null, source: null, reason: null, lecturerRequestedAt: null })
    // The signal is counted as before.
    expect(await ws.waitFor('feedback.created')).toMatchObject({ event: { type: 'need_example', slideIndex: 1 } })

    const example = await settled(student, lecture.id, event.id)
    expect(example).toEqual({
      status: 'ready',
      text: 'For instance: guessing 37 in 1 to 100 takes 7 halvings',
      title: 'Example from S1',
      concept: 'search',
      source: { kind: 'current_slide', title: 'Week 2', slide: 2, url: null },
      reason: null,
      lecturerRequestedAt: null,
    })
    expect(await schemaNames()).toEqual(['example_generation', 'example_review'])
    const review = (await mockRequests(aiMock))[1]!.messages.find(m => m.role === 'user')!.content
    expect(review).toContain('Binary search EXAMPLE: guessing 37')
    // The reviewer also checks the headline and the concept.
    expect(review).toContain('<example>Headline: Example from S1\nIllustrates: search\nFor instance: guessing 37')

    // The lecturer gets the example live and in the feedback list.
    expect(await ws.waitFor('example.updated')).toMatchObject({ eventId: event.id, example: { status: 'ready' } })
    const listed = (await owner.get(`/api/lectures/${lecture.id}/feedback`)).body.events.find((e: { id: string }) => e.id === event.id)
    expect(listed.example).toEqual(example)
    expect(await wikiRequests(wikiMock)).toHaveLength(0)
  })

  it('students on the same slide share one lookup', async () => {
    const { owner, course, student, lecture } = await presenting(['Binary search EXAMPLE: halving the range each step'], 0)
    const first = await needExample(student, lecture.id)
    await settled(student, lecture.id, first.id)
    const other = client(await createSession(uniqueName('stu'), 'student'))
    await other.post('/api/courses/join', { code: course.joinCode })
    const second = await needExample(other, lecture.id)
    expect((await settled(other, lecture.id, second.id))?.status).toBe('ready')
    expect(await schemaNames()).toEqual(['example_generation', 'example_review'])
    expect((await owner.get(`/api/lectures/${lecture.id}/feedback`)).body.events.filter((e: { example: unknown }) => e.example)).toHaveLength(2)
  })

  /** Ends the lecture and starts the next one with the same deck on `slide`. */
  async function nextLecture(w: Awaited<ReturnType<typeof presenting>>, slide: number) {
    await w.owner.post(`/api/lectures/${w.lecture.id}/end`)
    const lecture = (await w.owner.post(`/api/courses/${w.course.id}/lectures`, { deckId: w.deck.id })).body
    if (slide) await w.owner.put(`/api/lectures/${lecture.id}/slide`, { index: slide })
    await clearMockRequests(aiMock)
    return lecture as { id: string }
  }

  it('an example found for a slide is reused in a later lecture without asking the AI', async () => {
    const w = await presenting(['Intro', 'Binary search EXAMPLE: halving the range each step'], 1)
    const first = await settled(w.student, w.lecture.id, (await needExample(w.student, w.lecture.id)).id)
    const lecture = await nextLecture(w, 1)
    const other = client(await createSession(uniqueName('stu'), 'student'))
    await other.post('/api/courses/join', { code: w.course.joinCode })
    const event = await needExample(other, lecture.id)
    // Straight from the database: already in the reply, no lookup to wait for.
    expect(event.example).toEqual(first)
    expect(await settled(other, lecture.id, event.id)).toEqual(first)
    expect(await schemaNames()).toEqual([])
  })

  it('a student can ask the lecturer after the AI example; the lecturer sees and answers it', async () => {
    const { owner, student, lecture, ws } = await presenting(['Intro', 'Binary search EXAMPLE: halving the range each step'], 1)
    const event = await needExample(student, lecture.id)
    expect((await settled(student, lecture.id, event.id))?.status).toBe('ready')
    await ws.waitFor('example.updated')

    const asked = await student.post(`/api/lectures/${lecture.id}/examples/${event.id}/lecturer`)
    expect(asked.status).toBe(200)
    expect(asked.body.example).toMatchObject({ status: 'ready', text: 'For instance: halving the range each step', lecturerRequestedAt: expect.any(String) })
    expect(await ws.waitFor('example.updated')).toMatchObject({ eventId: event.id, example: { lecturerRequestedAt: asked.body.example.lecturerRequestedAt } })
    // Idempotent.
    expect((await student.post(`/api/lectures/${lecture.id}/examples/${event.id}/lecturer`)).body.example.lecturerRequestedAt).toBe(asked.body.example.lecturerRequestedAt)
    // Only the student's own AI example, and not by the lecturer.
    expect((await owner.post(`/api/lectures/${lecture.id}/examples/${event.id}/lecturer`)).status).toBe(403)

    const listed = (await owner.get(`/api/lectures/${lecture.id}/feedback`)).body.events.find((e: { id: string }) => e.id === event.id)
    expect(listed.example.lecturerRequestedAt).toBe(asked.body.example.lecturerRequestedAt)
    const answered = await owner.patch(`/api/lectures/${lecture.id}/questions/${event.id}`, { answered: true, wholeGroup: true })
    expect(answered.status).toBe(200)
    expect(answered.body.answeredAt).toEqual(expect.any(String))
  })

  it('only an AI example can be passed to the lecturer', async () => {
    const { student, lecture } = await presenting(['Intro', 'Nothing to see'], 1)
    const event = await needExample(student, lecture.id)
    expect((await settled(student, lecture.id, event.id))?.status).toBe('escalated')
    expect((await student.post(`/api/lectures/${lecture.id}/examples/${event.id}/lecturer`)).status).toBe(404)
  })

  it('lists the examples a student already got for a slide, newest first', async () => {
    const w = await presenting(['Binary search EXAMPLE: guessing a number by halving', 'Phone book EXAMPLE: open the middle page first'], 0)
    const empty = await w.student.get(`/api/lectures/${w.lecture.id}/examples`)
    expect(empty.body).toEqual({ deckId: w.deck.id, slideIndex: 0, examples: [] })
    const first = await settled(w.student, w.lecture.id, (await needExample(w.student, w.lecture.id)).id)
    const lecture = await nextLecture(w, 1)
    const again = await w.student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'need_example', slideIndex: 0 })
    const second = await settled(w.student, lecture.id, again.body.event.id)

    const listed = await w.student.get(`/api/lectures/${lecture.id}/examples?slideIndex=0`)
    expect(listed.body.slideIndex).toBe(0)
    expect(listed.body.examples.map((e: { example: { text: string } }) => e.example.text)).toEqual([second!.text, first!.text])
    // Default: the current slide (none there); other students see only their own.
    expect((await w.student.get(`/api/lectures/${lecture.id}/examples`)).body).toMatchObject({ slideIndex: 1, examples: [] })
    const other = client(await createSession(uniqueName('stu'), 'student'))
    await other.post('/api/courses/join', { code: w.course.joinCode })
    expect((await other.get(`/api/lectures/${lecture.id}/examples?slideIndex=0`)).body.examples).toEqual([])
    expect((await w.student.get(`/api/lectures/${lecture.id}/examples?slideIndex=-1`)).status).toBe(400)
    expect((await w.owner.get(`/api/lectures/${lecture.id}/examples`)).status).toBe(403)
  })

  it('a student asking again on the same slide gets a different example', async () => {
    const w = await presenting(['Binary search EXAMPLE: guessing a number by halving', 'Phone book EXAMPLE: open the middle page first'], 0)
    const first = await settled(w.student, w.lecture.id, (await needExample(w.student, w.lecture.id)).id)
    expect(first?.text).toBe('For instance: guessing a number by halving')
    const lecture = await nextLecture(w, 0)
    const again = await settled(w.student, lecture.id, (await needExample(w.student, lecture.id)).id)
    expect(again?.text).toBe('For instance: open the middle page first')
    const prompt = (await mockRequests(aiMock))[0]!.messages.find(m => m.role === 'user')!.content
    expect(prompt).toContain('<avoid>\n- For instance: guessing a number by halving\n</avoid>')
  })

  it('an example a few slides later in the same lecture is used (image-only slides skipped)', async () => {
    const { student, lecture } = await presenting(['Personas: identify distinct user groups', '', 'Persona example EXAMPLE: Max is 22 and uses the cinema app daily'], 0)
    const event = await needExample(student, lecture.id)
    expect(await settled(student, lecture.id, event.id)).toEqual({
      status: 'ready',
      text: 'For instance: Max is 22 and uses the cinema app daily',
      title: 'Example from S2',
      concept: 'example',
      source: { kind: 'current_deck', title: 'Week 2', slide: 3, url: null },
      reason: null,
      lecturerRequestedAt: null,
    })
    const prompt = (await mockRequests(aiMock))[0]!.messages.find(m => m.role === 'user')!.content
    expect(prompt).toContain('Nearby slide of the same lecture: "Week 2", slide 3')
    // Slide 2 has no text: it is not offered as a source.
    expect(prompt).not.toContain('"Week 2", slide 2\n')
  })

  it('a rejected example moves on to another deck of the course', async () => {
    const { student, lecture } = await presenting(
      ['Binary search trees EXAMPLE: REJECT this unsupported claim'],
      0,
      [{ title: 'Algorithms 1', texts: ['Hash tables', 'Binary search trees EXAMPLE: inserting 5 3 8 makes 5 the root'] }],
    )
    const event = await needExample(student, lecture.id)
    expect(await settled(student, lecture.id, event.id)).toEqual({
      status: 'ready',
      text: 'For instance: inserting 5 3 8 makes 5 the root',
      title: 'Example from S1',
      concept: 'trees',
      source: { kind: 'course_deck', title: 'Algorithms 1', slide: 2, url: null },
      reason: null,
      lecturerRequestedAt: null,
    })
    expect(await schemaNames()).toEqual(['example_generation', 'example_review', 'example_generation', 'example_review'])
  })

  it('tier 3: Wikipedia with a generic query only, cited with title and URL', async () => {
    const { student, lecture } = await presenting(['Light reactions in plants QUERY: Photosynthesis'], 0)
    const event = await needExample(student, lecture.id)
    const example = await settled(student, lecture.id, event.id)
    expect(example).toMatchObject({
      status: 'ready',
      source: { kind: 'web', title: 'Photosynthesis', slide: null, url: 'https://en.wikipedia.org/wiki/Photosynthesis' },
    })
    expect(example?.text).toContain('a leaf in sunlight')
    const searches = (await wikiRequests(wikiMock)).filter(r => r.params.list === 'search')
    // Only the generic query left the server: no slide text, course or lecture details.
    expect(searches.map(r => r.params.srsearch)).toEqual(['Photosynthesis'])
  })

  it('weak web sources: the request is passed to the lecturer', async () => {
    const { owner, student, lecture, ws } = await presenting(['Leaves and their cells QUERY: Stub'], 0)
    const event = await needExample(student, lecture.id)
    expect(await settled(student, lecture.id, event.id)).toEqual({ status: 'escalated', text: null, title: null, concept: null, source: null, reason: null, lecturerRequestedAt: null })
    expect(await ws.waitFor('example.updated')).toMatchObject({ eventId: event.id, example: { status: 'escalated' } })

    // The lecturer can mark it answered like a question, but not moderate it.
    expect((await owner.patch(`/api/lectures/${lecture.id}/questions/${event.id}`, { moderation: 'spam' })).status).toBe(404)
    const answered = await owner.patch(`/api/lectures/${lecture.id}/questions/${event.id}`, { answered: true })
    expect(answered.status).toBe(200)
    expect(answered.body.answeredAt).not.toBeNull()
    expect(await ws.waitFor('question.answered')).toMatchObject({ eventId: event.id })
  })

  it('answering one passed-on request answers all requests on that slide', async () => {
    const { owner, student, course, lecture } = await presenting(['Leaves and their cells QUERY: Stub', 'Roots QUERY: Stub'], 0)
    const [classmate, latecomer] = await Promise.all([1, 2].map(async () => {
      const c = client(await createSession(uniqueName('stu'), 'student'))
      await c.post('/api/courses/join', { code: course.joinCode })
      return c
    }))
    const first = await needExample(student, lecture.id)
    const second = await needExample(classmate!, lecture.id)
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 1 })
    const otherSlide = await needExample(latecomer!, lecture.id)
    for (const [who, event] of [[student, first], [classmate!, second], [latecomer!, otherSlide]] as const) {
      expect((await settled(who, lecture.id, event.id))?.status).toBe('escalated')
    }

    const res = await owner.patch(`/api/lectures/${lecture.id}/questions/${second.id}`, { answered: true, wholeGroup: true })
    expect(res.status).toBe(200)
    const { events } = (await owner.get<{ events: Array<{ id: string, answeredAt: string | null }> }>(`/api/lectures/${lecture.id}/feedback`)).body
    const answeredAt = (id: string) => events.find(e => e.id === id)?.answeredAt
    expect(answeredAt(first.id)).not.toBeNull()
    expect(answeredAt(second.id)).not.toBeNull()
    expect(answeredAt(otherSlide.id)).toBeNull()
  })

  it('an unavailable web search escalates', async () => {
    const { student, lecture } = await presenting([`Leaves and their cells QUERY: ${WIKI_FAIL}`], 0)
    const event = await needExample(student, lecture.id)
    expect((await settled(student, lecture.id, event.id))?.status).toBe('escalated')
  })

  it('an AI provider failure escalates without trying further tiers', async () => {
    const { student, lecture } = await presenting([`Binary search ${MOCK_FAIL} EXAMPLE: halving`], 0)
    const event = await needExample(student, lecture.id)
    // The student is told the AI failed (not "no example exists").
    expect(await settled(student, lecture.id, event.id)).toMatchObject({ status: 'escalated', reason: 'ai_failed' })
    expect(await schemaNames()).toEqual(['example_generation'])
    expect(await wikiRequests(wikiMock)).toHaveLength(0)
  })

  it('links to private addresses in the slides are never fetched', async () => {
    const { student, lecture } = await presenting([`Binary search trees, see ${wikiMock}/internal-page for more`], 0)
    const event = await needExample(student, lecture.id)
    expect((await settled(student, lecture.id, event.id))?.status).toBe('escalated')
    expect((await wikiRequests(wikiMock)).map(r => r.path)).not.toContain('/internal-page')
  })

  it('only the requesting student can read the request', async () => {
    const { owner, course, student, lecture } = await presenting(['Binary search EXAMPLE: halving the range'], 0)
    const event = await needExample(student, lecture.id)
    const path = `/api/lectures/${lecture.id}/examples/${event.id}`

    const classmate = client(await createSession(uniqueName('stu'), 'student'))
    await classmate.post('/api/courses/join', { code: course.joinCode })
    expect((await classmate.get(path)).status).toBe(404)
    expect((await owner.get(path)).status).toBe(403)
    const outsider = client(await createSession(uniqueName('out'), 'student'))
    expect((await outsider.get(path)).status).toBe(403)
    expect((await client().get(path)).status).toBe(401)
    await settled(student, lecture.id, event.id)
  })

  it('other signals do not start a lookup', async () => {
    const { student, lecture } = await presenting(['Binary search EXAMPLE: halving'], 0)
    const signal = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })).body.event
    expect(signal.example).toBeNull()
    await new Promise(r => setTimeout(r, 300))
    expect(await schemaNames()).toEqual([])
  })
})
