import { beforeEach, describe, expect, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { client, login, uniqueName } from '../fixtures/users'

describe('courses', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  it('a lecturer creates a course with a join code', async () => {
    const lecturer = await login(uniqueName('lec'), 'lecturer')
    const res = await lecturer.post('/api/courses', { title: '  Algorithms  ' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ title: 'Algorithms', liveLecture: null })
    expect(res.body.joinCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  })

  it('validates the title', async () => {
    const lecturer = await login(uniqueName('lec'), 'lecturer')
    const res = await lecturer.post('/api/courses', { title: '   ' })
    expect(res.status).toBe(400)
    expect(res.body.data.issues).toEqual([{ path: 'title', key: 'validation.title.required' }])
  })

  it('a student cannot create a course', async () => {
    const student = await login(uniqueName('stu'), 'student')
    const res = await student.post('/api/courses', { title: 'Nope' })
    expect(res.status).toBe(403)
    expect(res.body.data.code).toBe('forbidden')
  })

  it('a student joins by code once, idempotently, case-insensitive', async () => {
    const lecturer = await login(uniqueName('lec'), 'lecturer')
    const course = (await lecturer.post('/api/courses', { title: 'Databases' })).body
    const student = await login(uniqueName('stu'), 'student')

    const first = await student.post('/api/courses/join', { code: course.joinCode.toLowerCase() })
    expect(first.status).toBe(200)
    expect(first.body).toMatchObject({ id: course.id, title: 'Databases' })
    expect(first.body.joinCode).toBeUndefined()

    const second = await student.post('/api/courses/join', { code: course.joinCode })
    expect(second.status).toBe(200)
    expect(second.body.id).toBe(course.id)

    const list = await student.get('/api/courses')
    expect(list.body).toHaveLength(1)

    const detail = await lecturer.get(`/api/courses/${course.id}`)
    expect(detail.body.studentCount).toBe(1)
  })

  it('rejects unknown join codes', async () => {
    const student = await login(uniqueName('stu'), 'student')
    const res = await student.post('/api/courses/join', { code: 'ZZZZZZ' })
    expect(res.status).toBe(404)
    expect(res.body.data.code).toBe('invalid_join_code')
  })

  it('a lecturer cannot join a course', async () => {
    const lecturer = await login(uniqueName('lec'), 'lecturer')
    const course = (await lecturer.post('/api/courses', { title: 'X' })).body
    const res = await lecturer.post('/api/courses/join', { code: course.joinCode })
    expect(res.status).toBe(403)
  })

  it('lists courses per role', async () => {
    const lecA = await login(uniqueName('lecA'), 'lecturer')
    const lecB = await login(uniqueName('lecB'), 'lecturer')
    const a1 = (await lecA.post('/api/courses', { title: 'A1' })).body
    await lecA.post('/api/courses', { title: 'A2' })
    await lecB.post('/api/courses', { title: 'B1' })

    const listA = await lecA.get('/api/courses')
    expect(listA.body.map((c: { title: string }) => c.title).sort()).toEqual(['A1', 'A2'])
    expect(listA.body.every((c: { joinCode?: string }) => typeof c.joinCode === 'string')).toBe(true)

    const student = await login(uniqueName('stu'), 'student')
    expect((await student.get('/api/courses')).body).toEqual([])
    await student.post('/api/courses/join', { code: a1.joinCode })
    const listS = await student.get('/api/courses')
    expect(listS.body).toEqual([expect.objectContaining({ id: a1.id, title: 'A1', liveLecture: null })])
    expect(listS.body[0].ownerName).toMatch(/^lecA/)
  })

  it('requires a session', async () => {
    expect((await client().get('/api/courses')).status).toBe(401)
  })
})

describe('course access control', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  async function world() {
    const owner = await login(uniqueName('own'), 'lecturer')
    const otherLecturer = await login(uniqueName('oth'), 'lecturer')
    const member = await login(uniqueName('mem'), 'student')
    const outsider = await login(uniqueName('out'), 'student')
    const course = (await owner.post('/api/courses', { title: 'Secret' })).body
    await member.post('/api/courses/join', { code: course.joinCode })
    return { owner, otherLecturer, member, outsider, course }
  }

  it('the owner sees the join code, decks and lectures', async () => {
    const { owner, course } = await world()
    const res = await owner.get(`/api/courses/${course.id}`)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: course.id, isOwner: true, joinCode: course.joinCode, decks: [], lectures: [] })
  })

  it('an enrolled student sees the course without owner data', async () => {
    const { member, course } = await world()
    const res = await member.get(`/api/courses/${course.id}`)
    expect(res.status).toBe(200)
    expect(res.body.isOwner).toBe(false)
    expect(res.body.joinCode).toBeUndefined()
    expect(res.body.decks).toBeUndefined()
  })

  it('a student cannot read another course', async () => {
    const { outsider, course } = await world()
    const res = await outsider.get(`/api/courses/${course.id}`)
    expect(res.status).toBe(403)
    expect(res.body.data.code).toBe('forbidden')
  })

  it('another lecturer cannot read the course', async () => {
    const { otherLecturer, course } = await world()
    expect((await otherLecturer.get(`/api/courses/${course.id}`)).status).toBe(403)
  })

  it('returns 404 for unknown and 400 for malformed ids', async () => {
    const { owner } = await world()
    expect((await owner.get('/api/courses/01ARZ3NDEKTSV4RRFFQ69G5FAV')).body.data.code).toBe('not_found')
    expect((await owner.get('/api/courses/not-an-id')).status).toBe(400)
  })
})
