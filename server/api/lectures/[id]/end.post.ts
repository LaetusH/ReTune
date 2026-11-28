import { idParamsSchema } from '#shared/schemas/common'
import type { LectureState } from '#shared/types/domain'

export default defineEventHandler(async (event): Promise<LectureState> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { lecture, course } = await requireLectureAccess(event, id, 'owner')
  const ended = await endLecture(lecture)
  return toLectureState(ended, course, true)
})
