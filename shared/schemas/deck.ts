import { z } from 'zod'
import { IGNORE_SCOPES } from '../types/domain'
import { idSchema } from './common'

export const issueParamsSchema = z.object({ id: idSchema, issueId: idSchema })

/**
 * `PATCH /api/decks/:id/issues/:issueId`: ignore a false positive (in this deck, or as an ignored term
 * in all decks of the course), or restore it (an issue ignored course-wide: removes the term).
 */
export const updateIssueSchema = z.object({ ignored: z.boolean(), scope: z.enum(IGNORE_SCOPES).default('deck') })
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>

/** An ignored term of a course (`POST` body, `DELETE` query). */
export const ignoredTermSchema = z.object({
  term: z.string().trim().min(1, { error: 'validation.term.required' }).max(300, { error: 'validation.term.tooLong' }),
})
