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
  // A student may refer to the current slide or one shown before it, never to one still to come.
  if (input.slideIndex !== undefined && input.slideIndex > lecture.currentSlide) {
    throw apiError(400, 'validation', 'The slide has not been shown yet', { issues: [{ path: 'slideIndex', key: 'validation.slide.index' }] })
  }

  const limit = input.type === 'question'
    ? questionLimiter.consume(`${user.id}:${lecture.id}`)
    : signalCooldown.consume(signalKey(user.id, lecture.id, input.type))
  if (!limit.ok) {
    throw apiError(429, 'rate_limited', 'Feedback cooldown', { retryAfter: Math.ceil(limit.retryAfterMs / 1000) })
  }

  const db = useDb()
  const eventId = ulid()
  const isQuestion = input.type === 'question'
  const moderate = isQuestion && aiEnabled()
  const slideIndex = input.slideIndex ?? lecture.currentSlide
  // "Need an example" reuses an example found for the slide before, or starts a lookup
  // (or goes to the lecturer straight away without AI).
  const example = input.type === 'need_example' ? await initialExampleColumns(user.id, lecture.id, lecture.deckId, slideIndex) : null
  await db.insert(schema.feedbackEvents).values({
    id: eventId,
    lectureId: lecture.id,
    userId: user.id,
    type: input.type,
    text: input.text,
    deckId: lecture.deckId,
    // The server is the source of truth for the current slide; a student may name an earlier one.
    slideIndex,
    // Questions start pending and are classified in the background; without AI they count as useful.
    ...(isQuestion
      ? moderate
        ? { moderation: 'pending' as const }
        : { moderation: 'useful' as const, moderationSource: 'fallback' as const }
      : {}),
    ...example,
    // Same clock as `serverTime` (/api/me), which the 2-minute window is measured against;
    // the DB clock (e.g. a Docker VM) can drift from it.
    createdAt: new Date(),
  })
  const [row] = await db.select().from(schema.feedbackEvents).where(eq(schema.feedbackEvents.id, eventId))
  const created = toFeedbackEvent(row!)

  publish(topics.lectureFeedback(lecture.id), { type: 'feedback.created', lectureId: lecture.id, event: created })
  // Answer the student right away; the lecturer gets `question.moderated` when the AI is done.
  if (moderate) {
    event.waitUntil(moderateQuestion(eventId).catch((error) => {
      console.error(`[moderation] ${(error as Error).message}`)
    }))
  }
  else if (isQuestion) {
    // Without AI the question is useful right away; near-identical ones are grouped by their words.
    event.waitUntil(assignQuestionGroup(eventId).catch((error) => {
      console.error(`[question groups] ${(error as Error).message}`)
    }))
  }
  if (example?.exampleStatus === 'pending') {
    event.waitUntil(resolveExampleRequest(eventId).catch((error) => {
      console.error(`[examples] ${(error as Error).message}`)
    }))
  }

  setResponseStatus(event, 201)
  return { event: created, cooldown: isQuestion ? 0 : SIGNAL_COOLDOWN_MS / 1000 }
})
