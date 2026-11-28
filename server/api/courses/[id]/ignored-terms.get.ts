import { idParamsSchema } from '#shared/schemas/common'

/** Owner: the terms proofreading ignores in all decks of the course. */
export default defineEventHandler(async (event): Promise<{ terms: string[] }> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  await requireCourseOwner(event, id)
  return { terms: await listIgnoredTerms(id) }
})
