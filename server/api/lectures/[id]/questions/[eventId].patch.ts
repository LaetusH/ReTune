import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { questionParamsSchema, updateQuestionSchema } from '#shared/schemas/feedback'
import type { FeedbackEvent } from '#shared/types/domain'
import { topics } from '#shared/types/realtime'

/**
 * Lecturer: `{ answered: true }` and/or `{ moderation }` (overrides the AI) for questions;
 * `{ answered: true }` also for example requests for the lecturer (escalated need_example, or a
 * student asked for one after the AI example).
 * `wholeGroup: true` applies the change to every question of the question's group (similar questions),
 * or for an example request to every request passed on for the same slide (of the same deck); without it, a moderation
 * change takes the question out of its group.
 */
export default defineEventHandler(async (event): Promise<FeedbackEvent> => {
  const { id, eventId } = await getValidatedRouterParams(event, validateWith(questionParamsSchema))
  const { lecture } = await requireLectureAccess(event, id, 'owner')
  const input = await readValidatedBody(event, validateWith(updateQuestionSchema))
  const db = useDb()
  const { feedbackEvents } = schema
  const match = and(eq(feedbackEvents.id, eventId), eq(feedbackEvents.lectureId, lecture.id), inArray(feedbackEvents.type, ['question', 'need_example']))

  const [row] = await db.select().from(feedbackEvents).where(match).limit(1)
  if (!row) throw apiError(404, 'not_found', 'Question not found')
  // Example requests for the lecturer: passed on, or asked for after the AI example (answered only).
  const forLecturer = (r: typeof row) => r.exampleStatus === 'escalated' || (r.exampleStatus === 'ready' && r.exampleLecturerRequestedAt !== null)
  if (row.type === 'need_example' && (!forLecturer(row) || input.moderation)) {
    throw apiError(404, 'not_found', 'Question not found')
  }
  const targets = !input.wholeGroup
    ? [row]
    : row.type === 'need_example'
      ? await db.select().from(feedbackEvents).where(and(
          eq(feedbackEvents.lectureId, lecture.id),
          eq(feedbackEvents.type, 'need_example'),
          or(
            eq(feedbackEvents.exampleStatus, 'escalated'),
            and(eq(feedbackEvents.exampleStatus, 'ready'), isNotNull(feedbackEvents.exampleLecturerRequestedAt)),
          ),
          row.deckId === null ? isNull(feedbackEvents.deckId) : eq(feedbackEvents.deckId, row.deckId),
          row.slideIndex === null ? isNull(feedbackEvents.slideIndex) : eq(feedbackEvents.slideIndex, row.slideIndex),
        ))
      : row.questionGroupId
        ? await db.select().from(feedbackEvents).where(and(
            eq(feedbackEvents.lectureId, lecture.id),
            eq(feedbackEvents.type, 'question'),
            eq(feedbackEvents.questionGroupId, row.questionGroupId),
          ))
        : [row]
  const topic = topics.lectureFeedback(lecture.id)
  let updated = row

  if (input.answered) {
    const answeredAt = new Date()
    for (const target of targets.filter(t => !t.answeredAt)) {
      const [result] = await db.update(feedbackEvents).set({ answeredAt })
        .where(and(eq(feedbackEvents.id, target.id), isNull(feedbackEvents.answeredAt)))
      if (!result.affectedRows) continue
      if (target.id === row.id) updated = { ...updated, answeredAt }
      publish(topic, { type: 'question.answered', lectureId: lecture.id, eventId: target.id, answeredAt: answeredAt.toISOString() })
    }
  }

  if (input.moderation) {
    const moderation = { moderation: input.moderation, moderationReason: null, moderationSource: 'lecturer' as const }
    const changed = targets.filter(t => t.moderation !== input.moderation || t.moderationSource !== 'lecturer')
    if (changed.length) {
      await db.update(feedbackEvents).set(moderation).where(inArray(feedbackEvents.id, changed.map(t => t.id)))
      if (changed.some(t => t.id === row.id)) updated = { ...updated, ...moderation }
      for (const target of changed) publish(topic, { type: 'question.moderated', lectureId: lecture.id, eventId: target.id, ...moderation })
      // A question moved on its own leaves its group; ungrouped ones moved out of spam get one.
      const leaveGroup = !input.wholeGroup && changed.some(t => t.moderation !== input.moderation)
      event.waitUntil(regroupAfterModeration(lecture.id, changed.map(t => t.id), { leaveGroup }).catch((error) => {
        console.error(`[question groups] ${(error as Error).message}`)
      }))
    }
  }

  return toFeedbackEvent(updated)
})
