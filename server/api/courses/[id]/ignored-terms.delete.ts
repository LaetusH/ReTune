import { idParamsSchema } from '#shared/schemas/common'
import { ignoredTermSchema } from '#shared/schemas/deck'

/** Owner: `?term=` is reported again; issues ignored only through it are open again. */
export default defineEventHandler(async (event): Promise<{ terms: string[] }> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  await requireCourseOwner(event, id)
  const { term } = await getValidatedQuery(event, validateWith(ignoredTermSchema))
  return { terms: await removeIgnoredTerm(id, term) }
})
