import { describe, expect, it } from 'vitest'
import { generateJoinCode, isJoinCode, JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH, normalizeJoinCode } from '../../shared/utils/joinCode'
import { joinCourseSchema } from '../../shared/schemas/course'

describe('joinCode', () => {
  it('has 6 characters from the unambiguous alphabet', () => {
    for (let i = 0; i < 500; i++) {
      const code = generateJoinCode()
      expect(code).toHaveLength(JOIN_CODE_LENGTH)
      expect([...code].every(c => JOIN_CODE_ALPHABET.includes(c))).toBe(true)
    }
  })

  it('never uses ambiguous characters', () => {
    expect(JOIN_CODE_ALPHABET).not.toMatch(/[01IO]/)
    expect(JOIN_CODE_ALPHABET).toHaveLength(32)
  })

  it('maps random bytes onto the alphabet', () => {
    expect(generateJoinCode(() => new Uint8Array([0, 1, 31, 32, 255, 8]))).toBe('AB9A9J')
  })

  it('normalises user input', () => {
    expect(normalizeJoinCode(' ab3-x7k ')).toBe('AB3X7K')
    expect(isJoinCode('AB3X7K')).toBe(true)
    expect(isJoinCode('AB3X7')).toBe(false)
    expect(isJoinCode('AB3X7O')).toBe(false)
  })

  it('joinCourseSchema normalises and validates', () => {
    expect(joinCourseSchema.parse({ code: 'ab3x7k' })).toEqual({ code: 'AB3X7K' })
    expect(joinCourseSchema.safeParse({ code: 'nope' }).success).toBe(false)
  })
})
