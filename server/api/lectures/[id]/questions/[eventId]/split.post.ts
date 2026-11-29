import { questionParamsSchema } from '#shared/schemas/feedback'

/**
 * Lecturer: the question does not belong to its group of similar questions. It moves into a group of
 * its own and the rest of the group is summarised again (in the background). Changes arrive as
 * `questionGroup.updated`.
 */
export default defineEventHandler(async (event) => {
  const { id, eventId } = await getValidatedRouterParams(event, validateWith(questionParamsSchema))
  const { lecture } = await requireLectureAccess(event, id, 'owner')
  const oldGroupId = await splitQuestion(lecture.id, eventId)
  if (!oldGroupId) throw apiError(409, 'not_grouped', 'The question is not in a group with other questions')
  event.waitUntil(refreshGroup(lecture.id, oldGroupId).catch((error) => {
    console.error(`[question groups] ${(error as Error).message}`)
  }))
  return { ok: true }
})
