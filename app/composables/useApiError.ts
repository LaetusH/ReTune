import type { FormError } from '@nuxt/ui'
import type { ApiErrorData, ErrorCode } from '#shared/types/errors'
import { isErrorCode } from '#shared/types/errors'

interface FetchLikeError {
  statusCode?: number
  data?: { data?: Partial<ApiErrorData> } & Partial<ApiErrorData>
}

/** Extracts `{ code, ...data }` from a `$fetch` error (or `createError` payload). */
export function apiErrorData(error: unknown): ApiErrorData {
  const e = error as FetchLikeError | undefined
  const data = e?.data?.data ?? e?.data
  const code = data?.code
  return { ...data, code: isErrorCode(code) ? code : 'unknown' } as ApiErrorData
}

/**
 * Translates API errors by their stable code (`errors.<code>`), and validation
 * issues by their i18n keys. Unknown codes fall back to `errors.unknown`.
 */
export function useApiError() {
  const { t, te } = useI18n()
  const toast = useToast()

  function translateKey(key: string) {
    return te(key) ? t(key) : t('validation.invalid')
  }

  function message(error: unknown): string {
    const data = apiErrorData(error)
    return messageFor(data.code, data)
  }

  function messageFor(code: ErrorCode, data: Partial<ApiErrorData> = {}) {
    const key = `errors.${code}`
    if (!te(key)) return t('errors.unknown')
    return t(key, { seconds: data.retryAfter ?? 0 })
  }

  /** Field errors for `UForm.setErrors()` from a `validation` error. */
  function fieldErrors(error: unknown): FormError[] {
    const data = apiErrorData(error)
    if (data.code !== 'validation' || !data.issues) return []
    return data.issues.map(issue => ({ name: issue.path, message: translateKey(issue.key) }))
  }

  function notify(error: unknown) {
    toast.add({ title: message(error), color: 'error', icon: 'i-lucide-circle-alert' })
  }

  return { message, messageFor, fieldErrors, notify, code: (error: unknown) => apiErrorData(error).code, translateKey }
}
