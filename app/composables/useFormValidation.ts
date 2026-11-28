import type { FormError } from '@nuxt/ui'
import type { z } from 'zod'
import { zodIssuesToKeys } from '#shared/utils/validation'

/**
 * Turns a shared zod schema into a `UForm` `validate` function whose messages are
 * translated from `validation.*` keys (zod's own English text is never shown).
 */
export function useFormValidation<S extends z.ZodType>(schema: S) {
  const { translateKey } = useApiError()
  return (state: unknown): FormError[] => {
    const result = schema.safeParse(state)
    if (result.success) return []
    return zodIssuesToKeys(result.error.issues).map(issue => ({ name: issue.path, message: translateKey(issue.key) }))
  }
}
