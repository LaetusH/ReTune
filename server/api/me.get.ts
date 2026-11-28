import { eq } from 'drizzle-orm'
import type { Me } from '../../shared/types/domain'

export default defineEventHandler(async (event): Promise<Me> => {
  const user = await requireUser(event)
  const [row] = await useDb().select().from(schema.users).where(eq(schema.users.id, user.id)).limit(1)
  if (!row) {
    // The user was deleted (e.g. database reset): drop the stale session.
    await clearUserSession(event)
    throw apiError(401, 'unauthorized', 'User no longer exists')
  }
  return { id: row.id, name: row.name, role: row.role, hasPin: !!row.pinHash, serverTime: Date.now() }
})
