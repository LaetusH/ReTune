import { z } from 'zod'
import type { FeedbackType } from '../types/domain'
import { FEEDBACK_TYPES, QUESTION_CATEGORIES } from '../types/domain'
import { idSchema } from './common'

export const QUESTION_MAX = 500

export const questionTextSchema = z.string({ error: 'validation.question.required' })
  .trim()
  .min(1, { error: 'validation.question.required' })
  .max(QUESTION_MAX, { error: 'validation.question.tooLong' })

/** Types that can refer to an earlier slide than the one currently shown. */
export const SLIDE_REFERENCE_TYPES = ['question', 'need_example'] as const satisfies readonly FeedbackType[]

export function canReferenceSlide(type: FeedbackType) {
  return (SLIDE_REFERENCE_TYPES as readonly FeedbackType[]).includes(type)
}

const slideReferenceSchema = z.number({ error: 'validation.slide.index' })
  .int({ error: 'validation.slide.index' })
  .min(0, { error: 'validation.slide.index' })

/**
 * `text` is required for questions and dropped for the three signals. `slideIndex` (optional, questions
 * and "Need an example" only): the slide the student means, if not the current one; the server checks
 * that it was already shown (≤ the current slide).
 */
export const createFeedbackSchema = z.object({
  type: z.enum(FEEDBACK_TYPES, { error: 'validation.feedback.type' }),
  text: z.unknown().optional(),
  slideIndex: z.unknown().optional(),
}).transform((value, ctx) => {
  let slideIndex: number | undefined
  if (canReferenceSlide(value.type) && value.slideIndex !== undefined && value.slideIndex !== null) {
    const parsed = slideReferenceSchema.safeParse(value.slideIndex)
    if (!parsed.success) {
      ctx.addIssue({ code: 'custom', message: 'validation.slide.index', path: ['slideIndex'] })
      return z.NEVER
    }
    slideIndex = parsed.data
  }
  const extra = slideIndex === undefined ? {} : { slideIndex }
  if (value.type !== 'question') return { type: value.type, text: null, ...extra }
  const text = questionTextSchema.safeParse(value.text)
  if (!text.success) {
    for (const issue of text.error.issues) ctx.addIssue({ code: 'custom', message: issue.message, path: ['text'] })
    return z.NEVER
  }
  return { type: value.type, text: text.data, ...extra }
})

export const questionFormSchema = z.object({ text: questionTextSchema })
export interface QuestionFormInput {
  text: string
}

/**
 * Lecturer: mark answered and/or override the moderation category. `wholeGroup`: apply it to every
 * question of the question's group, or to every example request passed on for the same slide (without
 * it, a moderation change takes the question out of its group).
 */
export const updateQuestionSchema = z.object({
  answered: z.literal(true).optional(),
  moderation: z.enum(QUESTION_CATEGORIES).optional(),
  wholeGroup: z.boolean().optional(),
}).refine(v => v.answered !== undefined || v.moderation !== undefined, { error: 'validation.invalid' })

export const questionParamsSchema = z.object({ id: idSchema, eventId: idSchema })

export const feedbackQuerySchema = z.object({
  /** ISO timestamp: only events created at or after it. */
  since: z.iso.datetime({ offset: true, error: 'validation.since.invalid' }).optional(),
})

/** `GET /api/lectures/:id/examples?slideIndex=`: the slide of the current deck (default the current one). */
export const previousExamplesQuerySchema = z.object({
  slideIndex: z.coerce.number().pipe(slideReferenceSchema).optional(),
})
