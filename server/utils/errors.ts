import type { z } from 'zod'
import type { ApiErrorData, ErrorCode } from '../../shared/types/errors'

/**
 * Throws an API error with a stable `code`. `statusMessage` is developer-facing
 * English; the UI translates by `data.code`.
 */
export function apiError(statusCode: number, code: ErrorCode, statusMessage: string, extra: Omit<ApiErrorData, 'code'> = {}) {
  return createError({ statusCode, statusMessage, data: { code, ...extra } satisfies ApiErrorData })
}

/** Thrown from validators; h3 puts it into `error.data`, so its fields must be enumerable. */
export class ValidationFailure extends Error {
  code = 'validation' as const
  issues: ApiErrorData['issues']

  constructor(issues: ApiErrorData['issues']) {
    super('Validation failed')
    this.issues = issues
  }
}

/**
 * Validator for `readValidatedBody` / `getValidatedRouterParams` / `getValidatedQuery`.
 * Failures become `400 { code: 'validation', issues: [{ path, key }] }`.
 */
export function validateWith<S extends z.ZodType>(schema: S) {
  return (data: unknown): z.output<S> => {
    const result = schema.safeParse(data)
    if (result.success) return result.data
    throw new ValidationFailure(zodIssuesToKeys(result.error.issues))
  }
}
