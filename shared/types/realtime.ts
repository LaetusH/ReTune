import { z } from 'zod'
import { DECK_PROOFREAD_STATUSES, DECK_TOPIC_STATUSES, EXAMPLE_ESCALATION_REASONS, EXAMPLE_SOURCE_KINDS, EXAMPLE_STATUSES, FEEDBACK_TYPES, MODERATION_SOURCES, QUESTION_MODERATIONS } from './domain'

/* ---------- Topics ---------- */

export const topics = {
  /** Owner or enrolled. Carries `lecture.started`, `lecture.ended`. */
  course: (courseId: string) => `course:${courseId}` as const,
  /** Course owner only. Carries `deck.updated` (e.g. proofreading finished), `ignoredTerms.changed`. */
  courseDecks: (courseId: string) => `course:${courseId}:decks` as const,
  /** Course owner only. Carries `feedback.created`, `question.answered`, `question.moderated`, `questionGroup.updated`, `example.updated`. */
  lectureFeedback: (lectureId: string) => `lecture:${lectureId}:feedback` as const,
  /** Owner and enrolled. Carries `slide.changed`, `deck.changed`, `lecture.ended`. */
  lectureSlides: (lectureId: string) => `lecture:${lectureId}:slides` as const,
}

export type ParsedTopic
  = | { kind: 'course', id: string }
    | { kind: 'courseDecks', id: string }
    | { kind: 'lectureFeedback', id: string }
    | { kind: 'lectureSlides', id: string }

const ULID = '[0-9A-HJKMNP-TV-Z]{26}'
const COURSE_TOPIC = new RegExp(`^course:(${ULID})$`, 'i')
const COURSE_DECKS_TOPIC = new RegExp(`^course:(${ULID}):decks$`, 'i')
const LECTURE_TOPIC = new RegExp(`^lecture:(${ULID}):(feedback|slides)$`, 'i')

export function parseTopic(topic: string): ParsedTopic | null {
  const course = COURSE_TOPIC.exec(topic)
  if (course) return { kind: 'course', id: course[1]! }
  const courseDecks = COURSE_DECKS_TOPIC.exec(topic)
  if (courseDecks) return { kind: 'courseDecks', id: courseDecks[1]! }
  const lecture = LECTURE_TOPIC.exec(topic)
  if (lecture) return { kind: lecture[2] === 'feedback' ? 'lectureFeedback' : 'lectureSlides', id: lecture[1]! }
  return null
}

/* ---------- Server → client messages ---------- */

const deckInfoSchema = z.object({
  id: z.string(),
  title: z.string(),
  pageCount: z.number().int(),
  sizeBytes: z.number().int(),
  topic: z.object({
    status: z.enum(DECK_TOPIC_STATUSES),
    summary: z.string().nullable(),
    keywords: z.array(z.string()),
    outdated: z.boolean(),
  }),
  proofread: z.object({
    status: z.enum(DECK_PROOFREAD_STATUSES),
    typos: z.number().int(),
    contentNotes: z.number().int(),
    current: z.boolean(),
  }),
  revision: z.number().int(),
  used: z.boolean(),
  createdAt: z.string(),
})

const feedbackExampleSchema = z.object({
  status: z.enum(EXAMPLE_STATUSES),
  text: z.string().nullable(),
  title: z.string().nullable(),
  concept: z.string().nullable(),
  source: z.object({
    kind: z.enum(EXAMPLE_SOURCE_KINDS),
    title: z.string(),
    slide: z.number().int().nullable(),
    url: z.string().nullable(),
  }).nullable(),
  reason: z.enum(EXAMPLE_ESCALATION_REASONS).nullable(),
  lecturerRequestedAt: z.string().nullable(),
})

const feedbackEventSchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: z.enum(FEEDBACK_TYPES),
  deckId: z.string().nullable(),
  slideIndex: z.number().int().nullable(),
  text: z.string().nullable(),
  answeredAt: z.string().nullable(),
  moderation: z.enum(QUESTION_MODERATIONS).nullable(),
  moderationReason: z.string().nullable(),
  moderationSource: z.enum(MODERATION_SOURCES).nullable(),
  example: feedbackExampleSchema.nullable(),
  questionGroupId: z.string().nullable(),
  createdAt: z.string(),
})

export const realtimeMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('lecture.started'), courseId: z.string(), lectureId: z.string() }),
  z.object({ type: z.literal('lecture.ended'), courseId: z.string(), lectureId: z.string() }),
  z.object({ type: z.literal('feedback.created'), lectureId: z.string(), event: feedbackEventSchema }),
  z.object({ type: z.literal('question.answered'), lectureId: z.string(), eventId: z.string(), answeredAt: z.string() }),
  z.object({
    type: z.literal('question.moderated'),
    lectureId: z.string(),
    eventId: z.string(),
    moderation: z.enum(QUESTION_MODERATIONS),
    moderationReason: z.string().nullable(),
    moderationSource: z.enum(MODERATION_SOURCES),
  }),
  /** The group's summary and its complete member list: questions not in `eventIds` have left it. */
  z.object({
    type: z.literal('questionGroup.updated'),
    lectureId: z.string(),
    group: z.object({ id: z.string(), summary: z.string().nullable() }),
    eventIds: z.array(z.string()),
  }),
  z.object({ type: z.literal('example.updated'), lectureId: z.string(), eventId: z.string(), example: feedbackExampleSchema }),
  z.object({ type: z.literal('slide.changed'), lectureId: z.string(), index: z.number().int() }),
  z.object({ type: z.literal('deck.updated'), courseId: z.string(), deck: deckInfoSchema }),
  z.object({ type: z.literal('ignoredTerms.changed'), courseId: z.string(), terms: z.array(z.string()) }),
  z.object({ type: z.literal('deck.changed'), lectureId: z.string(), deck: deckInfoSchema.nullable(), index: z.number().int() }),
])

export type RealtimeMessage = z.infer<typeof realtimeMessageSchema>
export type RealtimeMessageType = RealtimeMessage['type']
export type RealtimeMessageOf<T extends RealtimeMessageType> = Extract<RealtimeMessage, { type: T }>

/** What actually goes over the wire from the server. */
export const serverFrameSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('event'), topic: z.string(), message: realtimeMessageSchema }),
  z.object({ kind: z.literal('subscribed'), topic: z.string() }),
  z.object({ kind: z.literal('error'), topic: z.string().optional(), code: z.string() }),
])
export type ServerFrame = z.infer<typeof serverFrameSchema>

/* ---------- Client → server messages (subscribe/unsubscribe only) ---------- */

export const clientFrameSchema = z.object({
  type: z.enum(['subscribe', 'unsubscribe']),
  topic: z.string().max(100),
})
export type ClientFrame = z.infer<typeof clientFrameSchema>
