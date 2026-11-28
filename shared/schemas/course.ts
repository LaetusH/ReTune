import { z } from 'zod'
import { isJoinCode, normalizeJoinCode } from '../utils/joinCode'

export const COURSE_TITLE_MAX = 120

export const createCourseSchema = z.object({
  title: z.string({ error: 'validation.title.required' })
    .trim()
    .min(1, { error: 'validation.title.required' })
    .max(COURSE_TITLE_MAX, { error: 'validation.title.tooLong' }),
})
export interface CreateCourseInput {
  title: string
}

export const joinCodeSchema = z.string({ error: 'validation.joinCode.required' })
  .transform(normalizeJoinCode)
  .refine(isJoinCode, { error: 'validation.joinCode.format' })

export const joinCourseSchema = z.object({ code: joinCodeSchema })
export interface JoinCourseInput {
  code: string
}
