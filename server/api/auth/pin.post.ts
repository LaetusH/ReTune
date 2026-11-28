import { eq } from 'drizzle-orm'
import { setPinSchema } from '#shared/schemas/auth'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { pin, currentPin } = await readValidatedBody(event, validateWith(setPinSchema))
  const db = useDb()
  const { users } = schema

  const [row] = await db.select().from(users).where(eq(users.id, user.id)).limit(1)
  if (!row) throw apiError(401, 'unauthorized', 'User no longer exists')

  if (row.pinHash) {
    const key = pinLimiterKey(row.name)
    const limit = pinAttemptLimiter.check(key)
    if (!limit.ok) {
      throw apiError(429, 'rate_limited', 'Too many PIN attempts', { retryAfter: Math.ceil(limit.retryAfterMs / 1000) })
    }
    if (!currentPin) throw apiError(400, 'pin_required', 'The current PIN is required to change it')
    if (!(await verifyPassword(row.pinHash, currentPin))) {
      pinAttemptLimiter.hit(key)
      throw apiError(401, 'invalid_pin', 'Wrong current PIN')
    }
  }

  await db.update(users).set({ pinHash: await hashPassword(pin) }).where(eq(users.id, user.id))
  return { ok: true }
})
