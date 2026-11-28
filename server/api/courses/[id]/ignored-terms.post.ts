import { idParamsSchema } from '#shared/schemas/common'
import { ignoredTermSchema } from '#shared/schemas/deck'

/** Owner: `{ term }` is no longer reported in any deck of the course (open issues with it are ignored). */
export default defineEventHandler(async (event): Promise<{ terms: string[] }> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  await requireCourseOwner(event, id)
  const { term } = await readValidatedBody(event, validateWith(ignoredTermSchema))
  return { terms: await addIgnoredTerm(id, term) }
})
