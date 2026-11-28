import { beforeEach, describe, expect, it } from 'vitest'
import { setupE2e } from '../setup/e2e'
import { resetDb } from '../setup/database'
import { client, cookieFrom, enter, login, uniqueName } from '../fixtures/users'

describe('auth', async () => {
  await setupE2e()
  beforeEach(() => resetDb())

  it('creates a new user and starts a session', async () => {
    const res = await enter({ name: '  Ada   Lovelace ', role: 'student' })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ name: 'Ada Lovelace', role: 'student' })
    expect(body.id).toHaveLength(26)

    const me = await client(cookieFrom(res)).get('/api/me')
    expect(me.status).toBe(200)
    expect(me.body).toMatchObject({ id: body.id, name: 'Ada Lovelace', role: 'student', hasPin: false })
    expect(typeof me.body.serverTime).toBe('number')
  })

  it('sets a long-lived, httpOnly session cookie', async () => {
    const res = await enter({ name: uniqueName(), role: 'student' })
    const cookie = res.headers.getSetCookie().join('\n')
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/Max-Age=31536000/)
  })

  it('rejects a taken name (case-insensitive) from someone else', async () => {
    await enter({ name: 'Grace', role: 'lecturer' })
    const res = await enter({ name: 'grace', role: 'lecturer' })
    expect(res.status).toBe(409)
    expect((await res.json()).data).toMatchObject({ code: 'name_taken', hasPin: false })
  })

  it('returns the user when the owner re-enters their PIN-less name', async () => {
    const first = await enter({ name: 'Linus', role: 'student' })
    const again = await enter({ name: 'Linus', role: 'student' }, cookieFrom(first))
    expect(again.status).toBe(200)
    expect((await again.json()).name).toBe('Linus')
  })

  it('logs in with a PIN from another device', async () => {
    const created = await enter({ name: 'Margaret', role: 'lecturer', pin: '4711' })
    const { id } = await created.json()
    const res = await enter({ name: 'Margaret', role: 'lecturer', pin: '4711' })
    expect(res.status).toBe(200)
    expect((await res.json()).id).toBe(id)
    const me = await client(cookieFrom(res)).get('/api/me')
    expect(me.body).toMatchObject({ id, hasPin: true })
  })

  it('requires the PIN for a protected name', async () => {
    await enter({ name: 'Barbara', role: 'student', pin: '1234' })
    const res = await enter({ name: 'Barbara', role: 'student' })
    expect(res.status).toBe(409)
    expect((await res.json()).data).toMatchObject({ code: 'pin_required', hasPin: true })
  })

  it('rejects a wrong PIN', async () => {
    await enter({ name: 'Edsger', role: 'student', pin: '1234' })
    const res = await enter({ name: 'Edsger', role: 'student', pin: '9999' })
    expect(res.status).toBe(401)
    expect((await res.json()).data.code).toBe('invalid_pin')
  })

  it('rate-limits PIN attempts after 5 failures', async () => {
    const name = uniqueName('rl')
    await enter({ name, role: 'student', pin: '1234' })
    for (let i = 0; i < 5; i++) {
      expect((await enter({ name, role: 'student', pin: '0000' })).status).toBe(401)
    }
    const blocked = await enter({ name, role: 'student', pin: '1234' })
    expect(blocked.status).toBe(429)
    const data = (await blocked.json()).data
    expect(data.code).toBe('rate_limited')
    expect(data.retryAfter).toBeGreaterThan(0)
  })

  it('rejects a role that differs from the stored one', async () => {
    await enter({ name: 'Alan', role: 'lecturer', pin: '1234' })
    const res = await enter({ name: 'Alan', role: 'student', pin: '1234' })
    expect(res.status).toBe(400)
    expect((await res.json()).data.code).toBe('role_mismatch')
  })

  it('returns validation issues as i18n keys', async () => {
    const res = await enter({ name: 'x', role: 'student', pin: '12' })
    expect(res.status).toBe(400)
    const data = (await res.json()).data
    expect(data.code).toBe('validation')
    expect(data.issues).toEqual([
      { path: 'name', key: 'validation.name.tooShort' },
      { path: 'pin', key: 'validation.pin.format' },
    ])
  })

  it('lets a user set a PIN to reclaim the name elsewhere', async () => {
    const name = uniqueName('pin')
    const user = await login(name, 'student')
    expect((await user.post('/api/auth/pin', { pin: '2468' })).status).toBe(200)

    // Changing it needs the current PIN.
    expect((await user.post('/api/auth/pin', { pin: '1357' })).body.data.code).toBe('pin_required')
    expect((await user.post('/api/auth/pin', { pin: '1357', currentPin: '0000' })).body.data.code).toBe('invalid_pin')
    expect((await user.post('/api/auth/pin', { pin: '1357', currentPin: '2468' })).status).toBe(200)

    expect((await enter({ name, role: 'student', pin: '1357' })).status).toBe(200)
  })

  it('requires a session to set a PIN', async () => {
    const res = await client().post('/api/auth/pin', { pin: '1234' })
    expect(res.status).toBe(401)
    expect(res.body.data.code).toBe('unauthorized')
  })

  it('logs out', async () => {
    const user = client(cookieFrom(await enter({ name: uniqueName(), role: 'student' })))
    const out = await user.post('/api/auth/logout')
    expect(out.status).toBe(200)
    const cleared = client(cookieFrom(out))
    expect((await cleared.get('/api/me')).status).toBe(401)
  })
})
