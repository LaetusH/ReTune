/** Stable error codes sent in `error.data.code`. The UI translates them via `errors.<code>`. */
export const ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'not_found',
  'validation',
  'name_taken',
  'pin_required',
  'invalid_pin',
  'role_mismatch',
  'rate_limited',
  'invalid_join_code',
  'already_live',
  'not_live',
  'invalid_file',
  'file_too_large',
  'deck_in_use',
  'deck_used',
  'not_grouped',
  'unknown',
] as const

export type ErrorCode = typeof ERROR_CODES[number]

export interface ApiErrorData {
  code: ErrorCode
  /** Seconds until a rate-limited action can be retried. */
  retryAfter?: number
  /** Whether the name in a `name_taken` error is protected by a PIN. */
  hasPin?: boolean
  /** Validation issues as i18n keys, keyed by field path. */
  issues?: Array<{ path: string, key: string }>
}

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value)
}
