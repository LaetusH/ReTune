import { eq } from 'drizzle-orm'
import { idParamsSchema } from '#shared/schemas/common'
import { createFeedbackSchema } from '#shared/schemas/feedback'
import type { FeedbackCreated } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

export default defineEventHandler(async (event): Promise<FeedbackCreated> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { user, lecture } = await requireLectureAccess(event, id, 'student')
  const input = await readValidatedBody(event, validateWith(createFeedbackSchema))
  if (lecture.status !== 'live') throw apiError(409, 'not_live', 'The lecture is not live')

  const limit = input.type === 'question'
    ? questionLimiter.consume(`${user.id}:${lecture.id}`)
    : signalCooldown.consume(signalKey(user.id, lecture.id, input.type))
  if (!limit.ok) {
    throw apiError(429, 'rate_limited', 'Feedback cooldown', { retryAfter: Math.ceil(limit.retryAfterMs / 1000) })
  }

  const db = useDb()
  const eventId = ulid()
  await db.insert(schema.feedbackEvents).values({
    id: eventId,
    lectureId: lecture.id,
    userId: user.id,
    type: input.type,
    text: input.text,
    // The server is the source of truth for the current slide.
    slideIndex: lecture.currentSlide,
    // Same clock as `serverTime` (/api/me), which the 2-minute window is measured against;
    // the DB clock (e.g. a Docker VM) can drift from it.
    createdAt: new Date(),
  })
  const [row] = await db.select().from(schema.feedbackEvents).where(eq(schema.feedbackEvents.id, eventId))
  const created = toFeedbackEvent(row!)

  publish(topics.lectureFeedback(lecture.id), { type: 'feedback.created', lectureId: lecture.id, event: created })

  setResponseStatus(event, 201)
  return { event: created, cooldown: input.type === 'question' ? 0 : SIGNAL_COOLDOWN_MS / 1000 }
})
