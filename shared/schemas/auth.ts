import { z } from 'zod'
import { ROLES } from '../types/domain'

export const NAME_MIN = 2
export const NAME_MAX = 32
export const NAME_PATTERN = /^[\p{L}\p{N} ._-]+$/u

/** Trims and collapses runs of whitespace to one space. */
export function normalizeName(value: string) {
  return value.trim().replace(/\s+/g, ' ')
}

export const nameSchema = z
  .string({ error: 'validation.name.required' })
  .transform(normalizeName)
  .pipe(z.string()
    .min(NAME_MIN, { error: 'validation.name.tooShort' })
    .max(NAME_MAX, { error: 'validation.name.tooLong' })
    .regex(NAME_PATTERN, { error: 'validation.name.invalidChars' }))

export const pinSchema = z
  .string({ error: 'validation.pin.required' })
  .regex(/^\d{4,8}$/, { error: 'validation.pin.format' })

const emptyToUndefined = (value: unknown) => (value === '' || value === null ? undefined : value)

export const roleSchema = z.enum(ROLES, { error: 'validation.role.required' })

export const enterSchema = z.object({
  name: nameSchema,
  role: roleSchema,
  pin: z.preprocess(emptyToUndefined, pinSchema.optional()),
})
/** Form state for the greeting (an empty PIN means "no PIN"). */
export interface EnterInput {
  name: string
  role: z.output<typeof roleSchema>
  pin?: string
}

export const setPinSchema = z.object({
  pin: pinSchema,
  /** Required when the user already has a PIN. */
  currentPin: z.preprocess(emptyToUndefined, pinSchema.optional()),
})
export interface SetPinInput {
  pin: string
  currentPin?: string
}
