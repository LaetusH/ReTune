import { eq } from 'drizzle-orm'
import { enterSchema } from '#shared/schemas/auth'
import type { PublicUser } from '../../../shared/types/domain'

export default defineEventHandler(async (event): Promise<PublicUser> => {
  const { name, role, pin } = await readValidatedBody(event, validateWith(enterSchema))
  const db = useDb()
  const { users } = schema

  const [existing] = await db.select().from(users).where(eq(users.name, name)).limit(1)

  if (!existing) {
    const id = ulid()
    const pinHash = pin ? await hashPassword(pin) : null
    try {
      await db.insert(users).values({ id, name, role, pinHash })
    }
    catch (error) {
      // Lost a race against another request creating the same name.
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw apiError(409, 'name_taken', 'This name is already in use', { hasPin: false })
      }
      throw error
    }
    const user = { id, name, role }
    await replaceUserSession(event, { user })
    return user
  }

  const user: PublicUser = { id: existing.id, name: existing.name, role: existing.role }

  if (existing.pinHash) {
    const key = pinLimiterKey(existing.name)
    const limit = pinAttemptLimiter.check(key)
    if (!limit.ok) {
      throw apiError(429, 'rate_limited', 'Too many PIN attempts', { retryAfter: Math.ceil(limit.retryAfterMs / 1000) })
    }
    if (!pin) throw apiError(409, 'pin_required', 'This name is protected by a PIN', { hasPin: true })
    if (!(await verifyPassword(existing.pinHash, pin))) {
      pinAttemptLimiter.hit(key)
      throw apiError(401, 'invalid_pin', 'Wrong PIN')
    }
    pinAttemptLimiter.reset(key)
    if (existing.role !== role) throw apiError(400, 'role_mismatch', `This name is registered as ${existing.role}`)
    await replaceUserSession(event, { user })
    return user
  }

  const session = await getUserSession(event)
  if (session.user?.id === existing.id) return user

  throw apiError(409, 'name_taken', 'This name is already in use', { hasPin: false })
})
