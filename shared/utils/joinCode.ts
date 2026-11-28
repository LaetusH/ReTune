/** No 0/O, 1/I: easy to read off a beamer and type on a phone. */
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const JOIN_CODE_LENGTH = 6

/** Random join code. `random` returns `length` random bytes (injectable for tests). */
export function generateJoinCode(random: (length: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = random(JOIN_CODE_LENGTH)
  let code = ''
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) {
    // 256 is a multiple of 32, so the modulo is unbiased.
    code += JOIN_CODE_ALPHABET[bytes[i]! % JOIN_CODE_ALPHABET.length]
  }
  return code
}

/** Upper-cases and strips spaces/dashes from user input. */
export function normalizeJoinCode(value: string) {
  return value.toUpperCase().replace(/[\s-]/g, '')
}

export function isJoinCode(value: string) {
  if (value.length !== JOIN_CODE_LENGTH) return false
  return [...value].every(c => JOIN_CODE_ALPHABET.includes(c))
}
