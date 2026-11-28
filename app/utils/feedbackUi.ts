import type { FeedbackType } from '#shared/types/domain'

/** Icons and colours per feedback type, shared by buttons, meter and lists. */
export const FEEDBACK_ICONS: Record<FeedbackType, string> = {
  too_fast: 'i-lucide-rabbit',
  too_slow: 'i-lucide-snail',
  need_example: 'i-lucide-lightbulb',
  question: 'i-lucide-message-circle-question',
}

export const FEEDBACK_COLORS = {
  too_fast: 'error',
  too_slow: 'info',
  need_example: 'warning',
  question: 'primary',
} as const satisfies Record<FeedbackType, string>
