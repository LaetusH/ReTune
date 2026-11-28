import { idParamsSchema } from '#shared/schemas/common'
import type { LectureState } from '#shared/types/domain'

export default defineEventHandler(async (event): Promise<LectureState> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { lecture, course, isOwner } = await requireLectureAccess(event, id, 'member')
  return toLectureState(lecture, course, isOwner)
})
