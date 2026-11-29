import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fetch } from '@nuxt/test-utils/e2e'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { login, uniqueName } from '../fixtures/users'
import { replaceFile, upload, world } from '../fixtures/decks'
import { makePdf } from '../fixtures/makePdf'
import type { WsClient } from '../fixtures/ws'
import { wsClient } from '../fixtures/ws'

describe('decks', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  it('uploads a PDF and stores its page count', async () => {
    const { owner, course } = await world()
    const pdf = await makePdf(5)
    const res = await upload(owner, course.id, pdf, 'Week 1 - Intro.pdf')
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ title: 'Week 1 - Intro', pageCount: 5, sizeBytes: pdf.length })

    const titled = await upload(owner, course.id, await makePdf(2), 'x.pdf', '  Custom title ')
    expect(titled.body.title).toBe('Custom title')

    const list = await owner.get(`/api/courses/${course.id}/decks`)
    expect(list.body.map((d: { pageCount: number }) => d.pageCount).sort()).toEqual([2, 5])
    const detail = await owner.get(`/api/courses/${course.id}`)
    expect(detail.body.decks).toHaveLength(2)
  })

  it('rejects non-PDF files and broken PDFs', async () => {
    const { owner, course } = await world()
    const text = await upload(owner, course.id, 'hello world', 'notes.pdf')
    expect(text.status).toBe(400)
    expect(text.body.data.code).toBe('invalid_file')
    const broken = await upload(owner, course.id, '%PDF-1.7\nthis is not really a pdf', 'broken.pdf')
    expect(broken.status).toBe(400)
    expect(broken.body.data.code).toBe('invalid_file')
  })

  it('rejects oversized uploads (MAX_UPLOAD_MB=1 in e2e)', async () => {
    const { owner, course } = await world()
    const big = new Uint8Array(1024 * 1024 + 200 * 1024)
    big.set(new TextEncoder().encode('%PDF-1.7\n'))
    const res = await upload(owner, course.id, big)
    expect(res.status).toBe(413)
    expect(res.body.data.code).toBe('file_too_large')
  })

  it('only the owner can upload and list decks', async () => {
    const { student, course } = await world()
    expect((await upload(student, course.id, await makePdf(1))).status).toBe(403)
    expect((await student.get(`/api/courses/${course.id}/decks`)).status).toBe(403)
  })

  it('streams the file to course members only', async () => {
    const { owner, student, course } = await world()
    const pdf = await makePdf(3)
    const deck = (await upload(owner, course.id, pdf)).body

    for (const member of [owner, student]) {
      const res = await fetch(`/api/decks/${deck.id}/file`, { headers: { cookie: member.cookie } })
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('application/pdf')
      expect(res.headers.get('cache-control')).toBe('private, max-age=3600')
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(pdf)
    }

    const outsider = await login(uniqueName('out'), 'student')
    expect((await fetch(`/api/decks/${deck.id}/file`, { headers: { cookie: outsider.cookie } })).status).toBe(403)
    expect((await fetch(`/api/decks/${deck.id}/file`)).status).toBe(401)
  })

  it('deletes a deck unless a live lecture uses it', async () => {
    const { owner, student, course } = await world()
    const deck = (await upload(owner, course.id, await makePdf(2))).body
    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, { deckId: deck.id })).body
    expect(lecture.deck).toMatchObject({ id: deck.id, pageCount: 2 })

    expect((await student.delete(`/api/decks/${deck.id}`)).status).toBe(403)
    const blocked = await owner.delete(`/api/decks/${deck.id}`)
    expect(blocked.status).toBe(409)
    expect(blocked.body.data.code).toBe('deck_in_use')

    await owner.post(`/api/lectures/${lecture.id}/end`)
    expect((await owner.delete(`/api/decks/${deck.id}`)).status).toBe(204)
    expect((await owner.get(`/api/decks/${deck.id}/file`)).status).toBe(404)
    expect((await owner.get(`/api/lectures/${lecture.id}`)).body.deck).toBeNull()
  })
})

describe('slides', async () => {
  await setupE2e()
  beforeEach(() => resetDb())
  const open: WsClient[] = []
  afterEach(() => {
    for (const ws of open.splice(0)) ws.close()
  })

  async function presenting(pages = 4) {
    const w = await world()
    const deck = (await upload(w.owner, w.course.id, await makePdf(pages))).body
    const lecture = (await w.owner.post(`/api/courses/${w.course.id}/lectures`, { deckId: deck.id })).body
    return { ...w, deck, lecture }
  }

  it('the slide endpoint clamps the index and persists it', async () => {
    const { owner, lecture } = await presenting(4)
    expect((await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 2 })).body).toEqual({ index: 2 })
    expect((await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 99 })).body).toEqual({ index: 3 })
    expect((await owner.put(`/api/lectures/${lecture.id}/slide`, { index: -5 })).body).toEqual({ index: 0 })
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 1 })
    expect((await owner.get(`/api/lectures/${lecture.id}`)).body.currentSlide).toBe(1)
    expect((await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 'x' })).status).toBe(400)
  })

  it('an ended lecture cannot switch decks, so it never marks a deck as used', async () => {
    const { owner, course, lecture } = await presenting(4)
    await owner.post(`/api/lectures/${lecture.id}/end`)
    const other = (await upload(owner, course.id, await makePdf(3))).body
    const res = await owner.patch(`/api/lectures/${lecture.id}`, { deckId: other.id })
    expect(res.status).toBe(409)
    expect(res.body.data.code).toBe('not_live')
    const decks = (await owner.get(`/api/courses/${course.id}/decks`)).body
    expect(decks.find((d: { id: string }) => d.id === other.id)).toMatchObject({ used: false })
    expect((await replaceFile(owner, other.id, await makePdf(2))).status).toBe(200)
  })

  it('only the owner can change slides', async () => {
    const { student, lecture } = await presenting()
    expect((await student.put(`/api/lectures/${lecture.id}/slide`, { index: 1 })).status).toBe(403)
  })

  it('feedback is stamped with the current slide', async () => {
    const { owner, student, lecture } = await presenting(6)
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 4 })
    const res = await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'need_example' })
    expect(res.body.event.slideIndex).toBe(4)
  })

  it('the screen receives slide.changed, and deck.changed when the deck changes', async () => {
    const { owner, ownerCookie, course, lecture } = await presenting(4)
    const screen = await wsClient(ownerCookie)
    open.push(screen)
    expect(await screen.subscribe(`lecture:${lecture.id}:slides`)).toMatchObject({ kind: 'subscribed' })

    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 3 })
    expect(await screen.waitFor('slide.changed')).toEqual({ type: 'slide.changed', lectureId: lecture.id, index: 3 })

    const other = (await upload(owner, course.id, await makePdf(7))).body
    const patched = await owner.patch(`/api/lectures/${lecture.id}`, { deckId: other.id })
    expect(patched.body).toMatchObject({ currentSlide: 0, deck: { id: other.id, pageCount: 7 } })
    expect(await screen.waitFor('deck.changed')).toMatchObject({ index: 0, deck: { id: other.id } })

    const cleared = await owner.patch(`/api/lectures/${lecture.id}`, { deckId: null })
    expect(cleared.body.deck).toBeNull()
  })

  it('switching back to a deck resumes on the slide it was left on', async () => {
    const { owner, course, deck, lecture } = await presenting(6)
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 4 })
    const other = (await upload(owner, course.id, await makePdf(3))).body
    expect((await owner.patch(`/api/lectures/${lecture.id}`, { deckId: other.id })).body.currentSlide).toBe(0)
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 2 })

    expect((await owner.patch(`/api/lectures/${lecture.id}`, { deckId: deck.id })).body).toMatchObject({ currentSlide: 4, deck: { id: deck.id } })
    expect((await owner.get(`/api/lectures/${lecture.id}`)).body.currentSlide).toBe(4)
    // Via "no deck" too, and for the second deck.
    await owner.patch(`/api/lectures/${lecture.id}`, { deckId: null })
    expect((await owner.patch(`/api/lectures/${lecture.id}`, { deckId: other.id })).body.currentSlide).toBe(2)
    // A new lecture starts every deck at slide 0.
    await owner.post(`/api/lectures/${lecture.id}/end`)
    const next = (await owner.post(`/api/courses/${course.id}/lectures`, { deckId: other.id })).body
    expect((await owner.patch(`/api/lectures/${next.id}`, { deckId: deck.id })).body.currentSlide).toBe(0)
  })

  it('feedback remembers its deck, so slide numbers stay apart after a deck switch', async () => {
    const { owner, student, course, deck, lecture } = await presenting(6)
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 3 })
    const before = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'question', text: 'Why is that?' })).body.event
    const other = (await upload(owner, course.id, await makePdf(6))).body
    await owner.patch(`/api/lectures/${lecture.id}`, { deckId: other.id })
    await owner.put(`/api/lectures/${lecture.id}/slide`, { index: 3 })
    const after = (await student.post(`/api/lectures/${lecture.id}/feedback`, { type: 'too_fast' })).body.event
    expect(before).toMatchObject({ deckId: deck.id, slideIndex: 3 })
    expect(after).toMatchObject({ deckId: other.id, slideIndex: 3 })
    const listed = (await owner.get(`/api/lectures/${lecture.id}/feedback`)).body.events
    expect(listed.map((e: { deckId: string }) => e.deckId)).toEqual([deck.id, other.id])
  })

  it('cannot select a deck from another course', async () => {
    const { owner, lecture } = await presenting()
    const otherCourse = (await owner.post('/api/courses', { title: 'Other' })).body
    const foreign = (await upload(owner, otherCourse.id, await makePdf(1))).body
    expect((await owner.patch(`/api/lectures/${lecture.id}`, { deckId: foreign.id })).status).toBe(404)
  })
})

describe('deck topics without AI', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  it('marks the topic as disabled', async () => {
    const { owner, course } = await world()
    const res = await upload(owner, course.id, await makePdf(2, { texts: ['Anything'] }))
    expect(res.body.topic).toEqual({ status: 'disabled', summary: null, keywords: [], outdated: false })
    const retried = await owner.post(`/api/decks/${res.body.id}/topic`)
    expect(retried.body.topic.status).toBe('disabled')
  })

  it('marks proofreading as disabled, also after a re-check or a new file', async () => {
    const { owner, course } = await world()
    const res = await upload(owner, course.id, await makePdf(2, { texts: ['Anything with teh typo'] }))
    expect(res.body.proofread).toEqual({ status: 'disabled', typos: 0, contentNotes: 0, current: false })
    expect(res.body.revision).toBe(1)
    expect((await owner.post(`/api/decks/${res.body.id}/proofread`)).body.proofread.status).toBe('disabled')
    const replaced = await replaceFile(owner, res.body.id, await makePdf(4))
    expect(replaced.status).toBe(200)
    expect(replaced.body).toMatchObject({ pageCount: 4, revision: 2, proofread: { status: 'disabled' } })
    expect((await owner.get(`/api/decks/${res.body.id}/issues`)).body).toEqual([])
  })
})
