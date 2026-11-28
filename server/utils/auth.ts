import type { H3Event } from 'h3'
import type { Role } from '../../shared/types/domain'

export async function requireUser(event: H3Event) {
  const session = await getUserSession(event)
  if (!session.user) throw apiError(401, 'unauthorized', 'Not logged in')
  return session.user
}

export async function requireRole(event: H3Event, role: Role) {
  const user = await requireUser(event)
  if (user.role !== role) throw apiError(403, 'forbidden', `Requires role ${role}`)
  return user
}

/** Failed PIN attempts: 5 per name per 5 minutes. */
export const pinAttemptLimiter = createRateLimiter({ limit: 5, windowMs: 5 * 60_000 })

export function pinLimiterKey(name: string) {
  return name.toLocaleLowerCase()
}
