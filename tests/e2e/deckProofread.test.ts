import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { makePdf } from '../fixtures/makePdf'
import { clearMockRequests, MOCK_FAIL, MOCK_SLOW, MOCK_SLOW_MS, mockRequests } from '../fixtures/openRouterMock'
import { replaceFile, upload, world } from '../fixtures/decks'
import type { WsClient } from '../fixtures/ws'
import { wsClient } from '../fixtures/ws'
import { topics } from '../../shared/types/realtime'
import type { DeckIssue } from '../../shared/types/domain'

const TEXTS = ['Search in teh tree', 'Arithmetic: 2 + 2 = 5', 'Summary']

describe('deck proofreading', async () => {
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

  /** A course whose owner listens to `course:{id}:decks`. */
  async function listening() {
    const w = await world()
    const ws = await wsClient(w.ownerCookie)
    open.push(ws)
    expect(await ws.subscribe(topics.courseDecks(w.course.id))).toMatchObject({ kind: 'subscribed' })
    return { ...w, ws }
  }

  it('checks the slides in the background and pushes the result to the owner', async () => {
    const { owner, course, ws } = await listening()
    const res = await upload(owner, course.id, await makePdf(3, { texts: TEXTS }), 'Week 3.pdf')
    expect(res.status).toBe(201)
    expect(res.body.proofread).toEqual({ status: 'pending', typos: 0, contentNotes: 0, current: true })
    expect(res.body.topic.status).toBe('ready')

    const pushed = await ws.waitFor('deck.updated')
    expect(pushed.courseId).toBe(course.id)
    expect(pushed.deck).toMatchObject({ id: res.body.id, proofread: { status: 'ready', typos: 1, contentNotes: 1 } })

    // The invented excerpt is dropped; issues come in slide order.
    const issues = (await owner.get<DeckIssue[]>(`/api/decks/${res.body.id}/issues`)).body
    expect(issues.map(({ id: _, ...issue }) => issue)).toEqual([
      { slideIndex: 0, kind: 'typo', excerpt: 'teh', suggestion: 'the', explanation: 'Spelling', ignored: false, ignoredInCourse: false },
      { slideIndex: 1, kind: 'content', excerpt: '2 + 2 = 5', suggestion: '2 + 2 = 4', explanation: 'Wrong sum', ignored: false, ignoredInCourse: false },
    ])

    // One request for the topic, one for proofreading, with the slide text.
    const requests = await mockRequests(mockUrl)
    expect(requests.map(r => r.response_format?.json_schema?.name).sort()).toEqual(['deck_proofread', 'deck_topic'])
    const prompt = requests.find(r => r.response_format?.json_schema?.name === 'deck_proofread')!.messages.find(m => m.role === 'user')!.content
    expect(prompt).toContain('Deck: Week 3')
    expect(prompt).toContain('Search in teh tree')

    // Listed decks carry the counts.
    expect((await owner.get(`/api/courses/${course.id}/decks`)).body[0].proofread.status).toBe('ready')
  })

  it('does not check unchanged slides again', async () => {
    const { owner, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(3, { texts: TEXTS }))).body
    // Also not while the first check is still running.
    expect((await owner.post(`/api/decks/${deck.id}/proofread`)).body.proofread).toMatchObject({ status: 'pending', current: true })
    expect((await ws.waitFor('deck.updated')).deck.proofread).toMatchObject({ status: 'ready', current: true })
    await clearMockRequests(mockUrl)

    const again = await owner.post(`/api/decks/${deck.id}/proofread`)
    expect(again.status).toBe(200)
    expect(again.body.proofread).toEqual({ status: 'ready', typos: 1, contentNotes: 1, current: true })
    expect(await mockRequests(mockUrl)).toEqual([])
  })

  it('keeps ignored issues ignored in a new version of the slides and can restore them', async () => {
    const { owner, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(3, { texts: TEXTS }))).body
    await ws.waitFor('deck.updated')
    const [typo] = (await owner.get<DeckIssue[]>(`/api/decks/${deck.id}/issues`)).body

    const ignored = await owner.patch(`/api/decks/${deck.id}/issues/${typo!.id}`, { ignored: true })
    expect(ignored.status).toBe(200)
    expect(ignored.body.issue.ignored).toBe(true)
    expect(ignored.body.deck.proofread).toMatchObject({ typos: 0, contentNotes: 1 })

    // The corrected version still has the ignored "mistake" (e.g. an intentional spelling).
    const replaced = await replaceFile(owner, deck.id, await makePdf(4, { texts: TEXTS }))
    expect(replaced.body.proofread.status).toBe('pending')
    expect((await ws.waitFor('deck.updated')).deck.proofread).toMatchObject({ status: 'ready', typos: 0, contentNotes: 1 })
    const [again] = (await owner.get<DeckIssue[]>(`/api/decks/${deck.id}/issues`)).body
    expect(again).toMatchObject({ excerpt: 'teh', ignored: true })

    const restored = await owner.patch(`/api/decks/${deck.id}/issues/${again!.id}`, { ignored: false })
    expect(restored.body.deck.proofread.typos).toBe(1)
    expect((await owner.patch(`/api/decks/${deck.id}/issues/${again!.id}`, { ignored: 'yes' })).status).toBe(400)
  })

  it('only the owner sees and changes issues', async () => {
    const { owner, student, studentCookie, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(3, { texts: TEXTS }))).body
    await ws.waitFor('deck.updated')
    const [typo] = (await owner.get<DeckIssue[]>(`/api/decks/${deck.id}/issues`)).body

    expect((await student.get(`/api/decks/${deck.id}/issues`)).status).toBe(403)
    expect((await student.patch(`/api/decks/${deck.id}/issues/${typo!.id}`, { ignored: true })).status).toBe(403)
    expect((await student.post(`/api/decks/${deck.id}/proofread`)).status).toBe(403)
    expect((await replaceFile(student, deck.id, await makePdf(1))).status).toBe(403)
    const studentWs = await wsClient(studentCookie)
    open.push(studentWs)
    expect(await studentWs.subscribe(topics.courseDecks(course.id))).toMatchObject({ kind: 'error' })

    // An issue of another deck is not found through this one.
    const other = (await upload(owner, course.id, await makePdf(1, { texts: ['Nothing wrong here'] }))).body
    expect((await owner.patch(`/api/decks/${other.id}/issues/${typo!.id}`, { ignored: true })).status).toBe(404)
  })

  it('replaces the file with a corrected version and checks it again', async () => {
    const { owner, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(3, { texts: TEXTS }))).body
    await ws.waitFor('deck.updated')
    await clearMockRequests(mockUrl)

    const fixed = await makePdf(4, { texts: ['Search in the tree', 'Arithmetic: 2 + 2 = 4'] })
    const replaced = await replaceFile(owner, deck.id, fixed)
    expect(replaced.status).toBe(200)
    expect(replaced.body).toMatchObject({ id: deck.id, pageCount: 4, sizeBytes: fixed.length, revision: 2, proofread: { status: 'pending' } })
    // The topic is kept (no new topic request) and marked as analysed for an earlier version.
    expect(replaced.body.topic).toEqual({ ...deck.topic, outdated: true })

    expect((await ws.waitFor('deck.updated')).deck.proofread).toEqual({ status: 'ready', typos: 0, contentNotes: 0, current: true })
    expect((await owner.get(`/api/decks/${deck.id}/issues`)).body).toEqual([])
    expect((await mockRequests(mockUrl)).map(r => r.response_format?.json_schema?.name)).toEqual(['deck_proofread'])

    const file = await owner.request('GET', `/api/decks/${deck.id}/file?v=2`)
    expect(file.headers.get('content-length')).toBe(String(fixed.length))

    expect((await replaceFile(owner, deck.id, 'not a pdf')).status).toBe(400)

    // The lecturer can re-analyse the topic for the new version.
    const reanalysed = await owner.post(`/api/decks/${deck.id}/topic`)
    expect(reanalysed.body.topic).toMatchObject({ status: 'ready', outdated: false, summary: 'Slides about 1 Slide 1 of 4 Search in the tree' })
  })

  it('never replaces a deck that a lecture has shown, also after the lecture ended', async () => {
    const { owner, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(2, { texts: TEXTS }))).body
    await ws.waitFor('deck.updated')
    expect(deck.used).toBe(false)

    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, { deckId: deck.id })).body
    expect(lecture.deck.used).toBe(true)
    expect((await ws.waitFor('deck.updated')).deck).toMatchObject({ id: deck.id, used: true })
    await owner.post(`/api/lectures/${lecture.id}/end`)

    const res = await replaceFile(owner, deck.id, await makePdf(1))
    expect(res.status).toBe(409)
    expect(res.body.data.code).toBe('deck_used')
    expect((await owner.get(`/api/courses/${course.id}/decks`)).body[0]).toMatchObject({ used: true, revision: 1, pageCount: 2 })
  })

  it('a deck chosen during a lecture is used too', async () => {
    const { owner, course } = await listening()
    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body
    const deck = (await upload(owner, course.id, await makePdf(2, { texts: TEXTS }))).body
    expect(deck.used).toBe(false)
    await owner.patch(`/api/lectures/${lecture.id}`, { deckId: deck.id })
    expect((await replaceFile(owner, deck.id, await makePdf(1))).body.data.code).toBe('deck_used')
  })

  it('ignores a term in all decks of the course, now and in later checks, until it is removed', async () => {
    const { owner, student, course, ws } = await listening()
    const first = (await upload(owner, course.id, await makePdf(1, { texts: ['Search in teh tree'] }))).body
    await ws.waitFor('deck.updated')
    const second = (await upload(owner, course.id, await makePdf(1, { texts: ['Insert into teh heap'] }))).body
    await ws.waitFor('deck.updated')
    const [typo] = (await owner.get<DeckIssue[]>(`/api/decks/${first.id}/issues`)).body

    const ignored = await owner.patch(`/api/decks/${first.id}/issues/${typo!.id}`, { ignored: true, scope: 'course' })
    expect(ignored.body.issue).toMatchObject({ ignored: true, ignoredInCourse: true })
    expect(ignored.body.deck.proofread.typos).toBe(0)
    expect(await ws.waitFor('ignoredTerms.changed')).toEqual({ type: 'ignoredTerms.changed', courseId: course.id, terms: ['teh'] })
    // Both decks are pushed with their new counts.
    const pushed = [await ws.waitFor('deck.updated'), await ws.waitFor('deck.updated')]
    expect(pushed.map(m => [m.deck.id, m.deck.proofread.typos]).sort()).toEqual([[first.id, 0], [second.id, 0]].sort())
    expect((await owner.get(`/api/courses/${course.id}/ignored-terms`)).body).toEqual({ terms: ['teh'] })

    // A later check (here: a new deck) ignores it from the start.
    const third = (await upload(owner, course.id, await makePdf(1, { texts: ['Sort teh list'] }))).body
    expect((await ws.waitFor('deck.updated')).deck).toMatchObject({ id: third.id, proofread: { status: 'ready', typos: 0 } })
    const [thirdIssue] = (await owner.get<DeckIssue[]>(`/api/decks/${third.id}/issues`)).body
    expect(thirdIssue).toMatchObject({ excerpt: 'teh', ignored: true, ignoredInCourse: true })

    // Restoring a course-wide ignored issue removes the term: it is reported again everywhere.
    const restored = await owner.patch(`/api/decks/${third.id}/issues/${thirdIssue!.id}`, { ignored: false })
    expect(restored.body.issue).toMatchObject({ ignored: false, ignoredInCourse: false })
    expect((await owner.get(`/api/courses/${course.id}/ignored-terms`)).body.terms).toEqual([])
    const decks = (await owner.get(`/api/courses/${course.id}/decks`)).body as Array<{ proofread: { typos: number } }>
    expect(decks.map(d => d.proofread.typos)).toEqual([1, 1, 1])

    expect((await student.get(`/api/courses/${course.id}/ignored-terms`)).status).toBe(403)
    expect((await student.post(`/api/courses/${course.id}/ignored-terms`, { term: 'x' })).status).toBe(403)
  })

  it('manages ignored terms directly', async () => {
    const { owner, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(3, { texts: TEXTS }))).body
    await ws.waitFor('deck.updated')
    const added = await owner.post(`/api/courses/${course.id}/ignored-terms`, { term: '  TEH ' })
    expect(added.body.terms).toEqual(['TEH'])
    // Case-insensitive: the "teh" issue is ignored, and adding it again changes nothing.
    expect((await owner.get(`/api/courses/${course.id}/decks`)).body[0].proofread).toMatchObject({ typos: 0, contentNotes: 1 })
    expect((await owner.post(`/api/courses/${course.id}/ignored-terms`, { term: 'teh' })).body.terms).toEqual(['TEH'])
    expect((await owner.post(`/api/courses/${course.id}/ignored-terms`, { term: ' ' })).status).toBe(400)

    const removed = await owner.request('DELETE', `/api/courses/${course.id}/ignored-terms?term=teh`)
    expect(removed.body.terms).toEqual([])
    expect((await owner.get<DeckIssue[]>(`/api/decks/${deck.id}/issues`)).body[0]).toMatchObject({ excerpt: 'teh', ignored: false })
  })

  it('reports a failed check and can retry it', async () => {
    const { owner, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(2, { texts: [`Broken ${MOCK_FAIL}`] }))).body
    expect((await ws.waitFor('deck.updated')).deck.proofread.status).toBe('failed')
    expect((await owner.post(`/api/decks/${deck.id}/proofread`)).body.proofread.status).toBe('pending')
    expect((await ws.waitFor('deck.updated')).deck.proofread.status).toBe('failed')
  })

  it('a newer check supersedes a running one', async () => {
    const { owner, course, ws } = await listening()
    const deck = (await upload(owner, course.id, await makePdf(2, { texts: [`Slow teh ${MOCK_SLOW}`] }))).body
    // Replaced while the slow check of the first file is still running.
    await replaceFile(owner, deck.id, await makePdf(2, { texts: ['Search in the tree'] }))
    expect((await ws.waitFor('deck.updated')).deck).toMatchObject({ revision: 2, proofread: { status: 'ready', typos: 0 } })
    await new Promise(resolve => setTimeout(resolve, MOCK_SLOW_MS + 500))
    expect(ws.frames.filter(f => f.kind === 'event')).toHaveLength(1)
    expect((await owner.get(`/api/decks/${deck.id}/issues`)).body).toEqual([])
  })
})
