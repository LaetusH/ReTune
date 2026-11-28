import { describe, expect, it } from 'vitest'
import { enterSchema, nameSchema, pinSchema, setPinSchema } from '../../shared/schemas/auth'
import { zodIssuesToKeys } from '../../shared/utils/validation'

function keys(result: { success: boolean, error?: { issues: never[] } | unknown }) {
  if (result.success) return []
  return zodIssuesToKeys((result as { error: { issues: never[] } }).error.issues).map(i => i.key)
}

describe('nameSchema', () => {
  it('trims and collapses whitespace', () => {
    expect(nameSchema.parse('  Ada   Lovelace ')).toBe('Ada Lovelace')
  })

  it('accepts letters, digits, space and -_.', () => {
    expect(nameSchema.parse('Jörg_2.0-x')).toBe('Jörg_2.0-x')
  })

  it('enforces length after normalisation', () => {
    expect(keys(nameSchema.safeParse(' a '))).toEqual(['validation.name.tooShort'])
    expect(keys(nameSchema.safeParse('x'.repeat(33)))).toEqual(['validation.name.tooLong'])
    expect(nameSchema.safeParse('x'.repeat(32)).success).toBe(true)
  })

  it('rejects other characters', () => {
    expect(keys(nameSchema.safeParse('Bob!'))).toEqual(['validation.name.invalidChars'])
    expect(keys(nameSchema.safeParse('<script>'))).toEqual(['validation.name.invalidChars'])
  })
})

describe('pinSchema', () => {
  it('accepts 4 to 8 digits', () => {
    expect(pinSchema.safeParse('1234').success).toBe(true)
    expect(pinSchema.safeParse('12345678').success).toBe(true)
  })

  it('rejects short, long and non-digit pins', () => {
    for (const pin of ['123', '123456789', '12a4', ' 1234']) {
      expect(keys(pinSchema.safeParse(pin))).toEqual(['validation.pin.format'])
    }
  })
})

describe('enterSchema', () => {
  it('treats an empty PIN as no PIN', () => {
    expect(enterSchema.parse({ name: 'Ada', role: 'student', pin: '' })).toEqual({ name: 'Ada', role: 'student' })
  })

  it('requires a valid role', () => {
    expect(keys(enterSchema.safeParse({ name: 'Ada', role: 'admin' }))).toEqual(['validation.role.required'])
  })

  it('maps missing fields to i18n keys, never zod text', () => {
    const result = enterSchema.safeParse({})
    expect(keys(result)).toEqual(['validation.name.required', 'validation.role.required'])
  })
})

describe('setPinSchema', () => {
  it('requires a pin and allows an optional current pin', () => {
    expect(setPinSchema.parse({ pin: '1234', currentPin: '' })).toEqual({ pin: '1234' })
    expect(setPinSchema.safeParse({}).success).toBe(false)
  })
})
