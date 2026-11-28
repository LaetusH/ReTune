import type { z } from 'zod'

export interface ValidationIssue {
  /** Dotted field path, e.g. `name`. Empty for form-level issues. */
  path: string
  /** i18n key, e.g. `validation.name.tooShort`. */
  key: string
}

/**
 * Maps zod issues to i18n keys. Schemas in `shared/schemas` set their messages to
 * `validation.<field>.<rule>` keys; anything else falls back to `validation.<code>`
 * so zod's own English text is never shown.
 */
export function zodIssuesToKeys(issues: readonly z.core.$ZodIssue[]): ValidationIssue[] {
  return issues.map(issue => ({
    path: issue.path.map(String).join('.'),
    key: issue.message.startsWith('validation.') ? issue.message : `validation.${issue.code}`,
  }))
}
