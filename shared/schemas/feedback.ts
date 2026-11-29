import { z } from 'zod'
import { FEEDBACK_TYPES, QUESTION_CATEGORIES } from '../types/domain'
import { idSchema } from './common'

export const QUESTION_MAX = 500

export const questionTextSchema = z.string({ error: 'validation.question.required' })
  .trim()
  .min(1, { error: 'validation.question.required' })
  .max(QUESTION_MAX, { error: 'validation.question.tooLong' })

/** `text` is required for questions and dropped for the three signals. */
export const createFeedbackSchema = z.object({
  type: z.enum(FEEDBACK_TYPES, { error: 'validation.feedback.type' }),
  text: z.unknown().optional(),
}).transform((value, ctx) => {
  if (value.type !== 'question') return { type: value.type, text: null }
  const text = questionTextSchema.safeParse(value.text)
  if (!text.success) {
    for (const issue of text.error.issues) ctx.addIssue({ code: 'custom', message: issue.message, path: ['text'] })
    return z.NEVER
  }
  return { type: value.type, text: text.data }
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
