import type { FeedbackType, QuestionCategory } from '#shared/types/domain'

/** Icons and colours per feedback type, shared by buttons, meter and lists. */
export const FEEDBACK_ICONS: Record<FeedbackType, string> = {
  too_fast: 'i-lucide-rabbit',
  too_slow: 'i-lucide-snail',
  need_example: 'i-lucide-lightbulb',
  question: 'i-lucide-message-circle-question',
}

/** Icons per question category, shared by the move buttons and the section headings. */
export const QUESTION_CATEGORY_ICONS: Record<QuestionCategory, string> = {
  useful: 'i-lucide-book-open',
  administrative: 'i-lucide-clipboard-list',
  low_value: 'i-lucide-thumbs-down',
  spam: 'i-lucide-ban',
}

export const FEEDBACK_COLORS = {
  too_fast: 'error',
  too_slow: 'info',
  need_example: 'warning',
  question: 'primary',
} as const satisfies Record<FeedbackType, string>
