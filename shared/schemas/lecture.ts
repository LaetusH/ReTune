import { z } from 'zod'
import { idSchema, optionalTitle } from './common'

export const LECTURE_TITLE_MAX = 160

export const startLectureSchema = z.object({
  title: optionalTitle(LECTURE_TITLE_MAX),
  deckId: z.preprocess(v => (v === '' || v === null ? undefined : v), idSchema.optional()),
})
export interface StartLectureInput {
  title?: string
  deckId?: string
}

export const updateLectureSchema = z.object({
  deckId: idSchema.nullable(),
})

export const slideIndexSchema = z.object({
  index: z.number({ error: 'validation.slide.index' }).int({ error: 'validation.slide.index' }),
})
