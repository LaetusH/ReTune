import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { client, createSession, login, uniqueName } from '../fixtures/users'
import type { WsClient } from '../fixtures/ws'
import { wsClient, wsRejected } from '../fixtures/ws'

async function courseWorld() {
  const ownerCookie = await createSession(uniqueName('own'), 'lecturer')
  const owner = client(ownerCookie)
  const studentCookie = await createSession(uniqueName('stu'), 'student')
  const student = client(studentCookie)
  const outsiderCookie = await createSession(uniqueName('out'), 'student')
  const outsider = client(outsiderCookie)
  const course = (await owner.post('/api/courses', { title: 'Networks' })).body
  await student.post('/api/courses/join', { code: course.joinCode })
  return { owner, ownerCookie, student, studentCookie, outsider, outsiderCookie, course }
}

describe('lectures', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  it('the owner starts a lecture; it shows as live; a second start is refused', async () => {
    const { owner, student, course } = await courseWorld()
    const res = await owner.post(`/api/courses/${course.id}/lectures`, { title: 'Week 1' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ title: 'Week 1', status: 'live', currentSlide: 0, deck: null, isOwner: true })

    const list = await student.get('/api/courses')
    expect(list.body[0].liveLecture).toBe(res.body.id)

    const again = await owner.post(`/api/courses/${course.id}/lectures`, {})
    expect(again.status).toBe(409)
    expect(again.body.data.code).toBe('already_live')
  })

  it('concurrent starts create exactly one live lecture', async () => {
    const { owner, course } = await courseWorld()
    const results = await Promise.all(Array.from({ length: 5 }, () => owner.post(`/api/courses/${course.id}/lectures`, {})))
    expect(results.filter(r => r.status === 201)).toHaveLength(1)
    expect(results.filter(r => r.status === 409)).toHaveLength(4)
  })

  it('members read the lecture state; outsiders cannot', async () => {
    const { owner, student, outsider, course } = await courseWorld()
    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body
    const asStudent = await student.get(`/api/lectures/${lecture.id}`)
    expect(asStudent.status).toBe(200)
    expect(asStudent.body).toMatchObject({ id: lecture.id, isOwner: false, course: { id: course.id, title: 'Networks' } })
    expect((await outsider.get(`/api/lectures/${lecture.id}`)).status).toBe(403)
  })

  it('only the owner sees the join code during a live lecture', async () => {
    const { owner, student, course } = await courseWorld()
    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body
    expect(lecture.course.joinCode).toBe(course.joinCode)
    expect((await owner.get(`/api/lectures/${lecture.id}`)).body.course.joinCode).toBe(course.joinCode)
    expect((await student.get(`/api/lectures/${lecture.id}`)).body.course.joinCode).toBeUndefined()
  })

  it('a student cannot start or end a lecture', async () => {
    const { owner, student, course } = await courseWorld()
    expect((await student.post(`/api/courses/${course.id}/lectures`, {})).status).toBe(403)
    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body
    expect((await student.post(`/api/lectures/${lecture.id}/end`)).status).toBe(403)
  })

  it('another lecturer cannot start a lecture in the course', async () => {
    const { course } = await courseWorld()
    const other = await login(uniqueName('oth'), 'lecturer')
    expect((await other.post(`/api/courses/${course.id}/lectures`, {})).status).toBe(403)
  })

  it('ending makes the course startable again and lists the lecture', async () => {
    const { owner, course } = await courseWorld()
    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body
    const ended = await owner.post(`/api/lectures/${lecture.id}/end`)
    expect(ended.status).toBe(200)
    expect(ended.body.status).toBe('ended')
    expect(ended.body.endedAt).not.toBeNull()

    // Idempotent.
    expect((await owner.post(`/api/lectures/${lecture.id}/end`)).body.status).toBe('ended')

    const detail = await owner.get(`/api/courses/${course.id}`)
    expect(detail.body.liveLecture).toBeNull()
    expect(detail.body.lectures).toEqual([expect.objectContaining({ id: lecture.id, status: 'ended' })])

    expect((await owner.post(`/api/courses/${course.id}/lectures`, {})).status).toBe(201)
  })

  it('rejects a deck from another course', async () => {
    const { owner, course } = await courseWorld()
    const res = await owner.post(`/api/courses/${course.id}/lectures`, { deckId: '01ARZ3NDEKTSV4RRFFQ69G5FAV' })
    expect(res.status).toBe(404)
  })
})

describe('websocket', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  const open: WsClient[] = []
  afterEach(() => {
    for (const ws of open.splice(0)) ws.close()
  })
  async function connect(cookie: string) {
    const ws = await wsClient(cookie)
    open.push(ws)
    return ws
  }

  it('rejects an unauthenticated upgrade', async () => {
    expect(await wsRejected('')).toBe(true)
    expect(await wsRejected('nuxt-auth-session=garbage')).toBe(true)
  })

  it('refuses unauthorised and unknown topics', async () => {
    const { owner, outsiderCookie, studentCookie, course } = await courseWorld()
    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body

    const outsider = await connect(outsiderCookie)
    expect(await outsider.subscribe(`course:${course.id}`)).toMatchObject({ kind: 'error', code: 'forbidden' })
    expect(await outsider.subscribe(`lecture:${lecture.id}:slides`)).toMatchObject({ kind: 'error', code: 'forbidden' })
    expect(await outsider.subscribe('nonsense')).toMatchObject({ kind: 'error', code: 'forbidden' })

    // Students may follow slides but never the feedback stream.
    const student = await connect(studentCookie)
    expect(await student.subscribe(`lecture:${lecture.id}:slides`)).toMatchObject({ kind: 'subscribed' })
    expect(await student.subscribe(`lecture:${lecture.id}:feedback`)).toMatchObject({ kind: 'error', code: 'forbidden' })
  })

  it('pushes lecture.started and lecture.ended to course subscribers', async () => {
    const { owner, studentCookie, course } = await courseWorld()
    const student = await connect(studentCookie)
    expect(await student.subscribe(`course:${course.id}`)).toMatchObject({ kind: 'subscribed' })

    const lecture = (await owner.post(`/api/courses/${course.id}/lectures`, {})).body
    expect(await student.waitFor('lecture.started')).toEqual({ type: 'lecture.started', courseId: course.id, lectureId: lecture.id })

    const slides = await connect(studentCookie)
    await slides.subscribe(`lecture:${lecture.id}:slides`)

    await owner.post(`/api/lectures/${lecture.id}/end`)
    expect(await student.waitFor('lecture.ended')).toMatchObject({ lectureId: lecture.id })
    expect(await slides.waitFor('lecture.ended')).toMatchObject({ lectureId: lecture.id })
  })

  it('stops pushing after unsubscribe', async () => {
    const { owner, studentCookie, course } = await courseWorld()
    const student = await connect(studentCookie)
    await student.subscribe(`course:${course.id}`)
    student.socket.send(JSON.stringify({ type: 'unsubscribe', topic: `course:${course.id}` }))
    // Round-trip a subscribe to another topic so the unsubscribe is processed first.
    await student.subscribe('nonsense')
    await owner.post(`/api/courses/${course.id}/lectures`, {})
    await expect(student.waitFor('lecture.started', 500)).rejects.toThrow(/Timed out/)
  })
})
