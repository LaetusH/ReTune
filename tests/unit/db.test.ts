import { describe, expect, it } from 'vitest'
import { isRetryableTxError } from '../../server/utils/db'

describe('isRetryableTxError', () => {
  it('finds deadlocks and snapshot conflicts, also wrapped by Drizzle', () => {
    expect(isRetryableTxError({ code: 'ER_LOCK_DEADLOCK' })).toBe(true)
    expect(isRetryableTxError(new Error('Failed query', { cause: { code: 'ER_CHECKREAD' } }))).toBe(true)
    expect(isRetryableTxError({ code: 'ER_DUP_ENTRY' })).toBe(false)
    expect(isRetryableTxError(undefined)).toBe(false)
  })
})
