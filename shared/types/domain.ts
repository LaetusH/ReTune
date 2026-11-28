export const ROLES = ['lecturer', 'student'] as const
export type Role = typeof ROLES[number]

export const LECTURE_STATUSES = ['live', 'ended'] as const
export type LectureStatus = typeof LECTURE_STATUSES[number]

/** The three one-tap signals. `question` carries free text. */
export const FEEDBACK_SIGNALS = ['too_fast', 'too_slow', 'need_example'] as const
export type FeedbackSignal = typeof FEEDBACK_SIGNALS[number]

export const FEEDBACK_TYPES = [...FEEDBACK_SIGNALS, 'question'] as const
export type FeedbackType = typeof FEEDBACK_TYPES[number]

/**
 * AI topic analysis of an uploaded deck: `ready` (summary + keywords), `no_text` (no extractable
 * text, e.g. scanned slides), `failed` (the AI request failed, can be retried), `disabled` (no API key).
 */
export const DECK_TOPIC_STATUSES = ['ready', 'no_text', 'failed', 'disabled'] as const
export type DeckTopicStatus = typeof DECK_TOPIC_STATUSES[number]

export interface DeckTopic {
  status: DeckTopicStatus
  summary: string | null
  keywords: string[]
}

/**
 * Moderation of a question: `pending` while the AI classifies it, then one of the categories.
 * `useful` (on-topic) and `administrative` questions are shown to the lecturer by default, in separate
 * sections; `low_value` and `spam` only with "show all".
 */
export const QUESTION_CATEGORIES = ['useful', 'administrative', 'low_value', 'spam'] as const
export type QuestionCategory = typeof QUESTION_CATEGORIES[number]
export const QUESTION_MODERATIONS = ['pending', ...QUESTION_CATEGORIES] as const
export type QuestionModeration = typeof QUESTION_MODERATIONS[number]
/** `fallback`: no AI configured, or the AI request failed (the question counts as useful). */
export const MODERATION_SOURCES = ['ai', 'lecturer', 'fallback'] as const
export type ModerationSource = typeof MODERATION_SOURCES[number]

/**
 * "Need an example" requests (need_example signals): `pending` while the server looks for a
 * source-grounded example, `ready` (an AI-generated example with its source), `escalated` (no
 * trustworthy example: passed to the lecturer). Null when no example was attempted (per-student limit).
 */
export const EXAMPLE_STATUSES = ['pending', 'ready', 'escalated'] as const
export type ExampleStatus = typeof EXAMPLE_STATUSES[number]

/**
 * Where an example comes from, in the order the server tries them: the current slide and the slides
 * around it in the same deck (`current_deck`), other course slides, links on them, Wikipedia.
 */
export const EXAMPLE_SOURCE_KINDS = ['current_slide', 'current_deck', 'course_deck', 'link', 'web'] as const
export type ExampleSourceKind = typeof EXAMPLE_SOURCE_KINDS[number]

export interface ExampleSource {
  kind: ExampleSourceKind
  /** Deck title (slides) or page title (links, web). */
  title: string
  /** 1-based slide number (slides only). */
  slide: number | null
  /** http(s) URL (links, web only). */
  url: string | null
}

/**
 * Why a request went to the lecturer without a real search: `ai_unavailable` (no API key configured),
 * `ai_failed` (the AI service failed or timed out). Null for "no well-supported example found".
 */
export const EXAMPLE_ESCALATION_REASONS = ['ai_unavailable', 'ai_failed'] as const
export type ExampleEscalationReason = typeof EXAMPLE_ESCALATION_REASONS[number]

export interface FeedbackExample {
  status: ExampleStatus
  /** AI-generated, plain text; only when `ready`. */
  text: string | null
  /** AI-generated headline: what the example is about (`ready` only, may be null). */
  title: string | null
  /** The concept of the slide the example illustrates (`ready` only, may be null). */
  concept: string | null
  source: ExampleSource | null
  /** Only when `escalated` because of the AI itself. */
  reason: ExampleEscalationReason | null
}

export interface PublicUser {
  id: string
  name: string
  role: Role
}

export interface Me extends PublicUser {
  hasPin: boolean
  /** Server time in ms since epoch, used by clients to compute a clock offset. */
  serverTime: number
}

export interface CourseSummary {
  id: string
  title: string
  ownerName: string
  liveLecture: string | null
  /** Only present for the owner. */
  joinCode?: string
}

export interface DeckInfo {
  id: string
  title: string
  pageCount: number
  sizeBytes: number
  topic: DeckTopic
  createdAt: string
}

export interface LectureSummary {
  id: string
  title: string | null
  status: LectureStatus
  startedAt: string
  endedAt: string | null
}

export interface CourseDetail extends CourseSummary {
  isOwner: boolean
  /** Owner only. */
  decks?: DeckInfo[]
  /** Owner only. */
  lectures?: LectureSummary[]
  studentCount?: number
}

export interface LectureState {
  id: string
  title: string | null
  status: LectureStatus
  currentSlide: number
  startedAt: string
  endedAt: string | null
  /** `joinCode` is owner only, so late students can still join a running lecture. */
  course: { id: string, title: string, joinCode?: string }
  deck: DeckInfo | null
  isOwner: boolean
}

export interface FeedbackEvent {
  id: string
  userId: string
  type: FeedbackType
  slideIndex: number | null
  text: string | null
  answeredAt: string | null
  /** Questions only; null for signals. */
  moderation: QuestionModeration | null
  moderationReason: string | null
  moderationSource: ModerationSource | null
  /** `need_example` only; null for other types (and when no example was attempted). */
  example: FeedbackExample | null
  createdAt: string
}

/** Response of `GET /api/lectures/:id/examples/:eventId` (the requesting student only). */
export interface ExampleState {
  eventId: string
  example: FeedbackExample | null
}

/** Response of `POST /api/lectures/:id/feedback`. */
export interface FeedbackCreated {
  event: FeedbackEvent
  /** Seconds until the same signal can be sent again (0 for questions). */
  cooldown: number
}

/** Response of `GET /api/lectures/:id/feedback`. */
export interface FeedbackList {
  events: FeedbackEvent[]
  enrolled: number
  serverTime: number
}
