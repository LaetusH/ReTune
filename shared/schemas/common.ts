import { z } from 'zod'

/** ULID route parameter. */
export const idSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/i, { error: 'validation.id.invalid' })

export const idParamsSchema = z.object({ id: idSchema })

export const optionalTitle = (max: number) => z.preprocess(
  value => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().max(max, { error: 'validation.title.tooLong' }).optional(),
)
