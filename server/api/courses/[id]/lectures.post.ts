import { idParamsSchema } from '#shared/schemas/common'
import { startLectureSchema } from '#shared/schemas/lecture'
import type { LectureState } from '#shared/types/domain'

export default defineEventHandler(async (event): Promise<LectureState> => {
  const { id } = await getValidatedRouterParams(event, validateWith(idParamsSchema))
  const { course } = await requireCourseOwner(event, id)
  const input = await readValidatedBody(event, validateWith(startLectureSchema))
  const lecture = await startLecture(course.id, input)
  setResponseStatus(event, 201)
  return toLectureState(lecture, course, true)
})
