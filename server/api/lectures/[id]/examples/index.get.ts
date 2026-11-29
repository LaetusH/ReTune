import { idParamsSchema } from '#shared/schemas/common'
import { previousExamplesQuerySchema } from '#shared/schemas/feedback'
import type { PreviousExamples } from '#shared/types/domain'

/**
 * Student: the examples they were already given for a slide of the deck shown now (default the
 * current slide), so "Need an example" can show them again before another one is requested.
 */
export default defineEventHandler(async (event): Promise<PreviousExamples> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { user, lecture } = await requireLectureAccess(event, id, 'student')
  const query = await getValidatedQuery(event, validateWith(previousExamplesQuerySchema))
  await escalateStaleExamples(lecture.id)
  const slideIndex = query.slideIndex ?? lecture.currentSlide
  setResponseHeader(event, 'cache-control', 'no-store')
  return { deckId: lecture.deckId, slideIndex, examples: await previousExamples(user.id, lecture.id, lecture.deckId, slideIndex) }
})
