import { sql } from 'drizzle-orm'
import {
  char,
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core'
import { ulid } from 'ulid'
import { DECK_ISSUE_KINDS, IGNORE_SCOPES, DECK_PROOFREAD_STATUSES, DECK_TOPIC_STATUSES, EXAMPLE_ESCALATION_REASONS, EXAMPLE_SOURCE_KINDS, EXAMPLE_STATUSES, FEEDBACK_TYPES, LECTURE_STATUSES, MODERATION_SOURCES, QUESTION_MODERATIONS, ROLES } from '../../shared/types/domain'

const id = () => varchar('id', { length: 26 }).primaryKey().$defaultFn(() => ulid())
const ref = (name: string) => varchar(name, { length: 26 })
const timestamp = (name: string) => datetime(name, { mode: 'date', fsp: 3 })
const createdAt = () => timestamp('created_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`)

export const users = mysqlTable('users', {
  id: id(),
  // utf8mb4 with the default case-insensitive collation: the unique index is case-insensitive.
  name: varchar('name', { length: 32 }).notNull(),
  role: mysqlEnum('role', ROLES).notNull(),
  pinHash: varchar('pin_hash', { length: 255 }),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('users_name_unique').on(t.name),
])

export const courses = mysqlTable('courses', {
  id: id(),
  title: varchar('title', { length: 120 }).notNull(),
  joinCode: char('join_code', { length: 6 }).notNull(),
  ownerId: ref('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('courses_join_code_unique').on(t.joinCode),
  index('courses_owner_idx').on(t.ownerId),
])

export const enrollments = mysqlTable('enrollments', {
  courseId: ref('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  userId: ref('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, t => [
  primaryKey({ columns: [t.courseId, t.userId] }),
  index('enrollments_user_idx').on(t.userId),
])

export const decks = mysqlTable('decks', {
  id: id(),
  courseId: ref('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 160 }).notNull(),
  fileKey: varchar('file_key', { length: 255 }).notNull(),
  pageCount: int('page_count').notNull(),
  sizeBytes: int('size_bytes').notNull(),
  topicStatus: mysqlEnum('topic_status', DECK_TOPIC_STATUSES).notNull().default('disabled'),
  topicSummary: varchar('topic_summary', { length: 1000 }),
  /** Newline-separated (no JSON columns). */
  topicKeywords: varchar('topic_keywords', { length: 500 }),
  /** File revision the topic was analysed for. */
  topicRevision: int('topic_revision').notNull().default(1),
  proofreadStatus: mysqlEnum('proofread_status', DECK_PROOFREAD_STATUSES).notNull().default('unchecked'),
  /** Token of the running check: a result is only stored if it is still the latest run. */
  proofreadRun: varchar('proofread_run', { length: 26 }),
  /** File revision the last (or running) check was for: checking the same file again finds nothing new. */
  proofreadRevision: int('proofread_revision'),
  /** Open issue counts, kept in sync with `deck_issues` (no aggregate query per deck listing). */
  proofreadTypos: int('proofread_typos').notNull().default(0),
  proofreadContent: int('proofread_content').notNull().default(0),
  revision: int('revision').notNull().default(1),
  /** First time a lecture showed the deck; from then on the file cannot be replaced. */
  usedAt: timestamp('used_at'),
  createdAt: createdAt(),
}, t => [
  index('decks_course_idx').on(t.courseId),
])

export const deckIssues = mysqlTable('deck_issues', {
  id: id(),
  deckId: ref('deck_id').notNull().references(() => decks.id, { onDelete: 'cascade' }),
  slideIndex: int('slide_index').notNull(),
  kind: mysqlEnum('kind', DECK_ISSUE_KINDS).notNull(),
  excerpt: varchar('excerpt', { length: 300 }).notNull(),
  suggestion: varchar('suggestion', { length: 300 }),
  explanation: varchar('explanation', { length: 300 }),
  ignoredAt: timestamp('ignored_at'),
  /** `course`: ignored through an ignored term of the course. */
  ignoredScope: mysqlEnum('ignored_scope', IGNORE_SCOPES),
  createdAt: createdAt(),
}, t => [
  index('deck_issues_deck_idx').on(t.deckId, t.slideIndex),
])

/** Excerpts the lecturer never wants reported in any deck of the course (e.g. names, technical terms). */
export const courseIgnoredTerms = mysqlTable('course_ignored_terms', {
  id: id(),
  courseId: ref('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  /** Compared case-insensitively (default collation), like the unique index. */
  term: varchar('term', { length: 300 }).notNull(),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('course_ignored_terms_unique').on(t.courseId, t.term),
])

export const lectures = mysqlTable('lectures', {
  id: id(),
  courseId: ref('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 160 }),
  status: mysqlEnum('status', LECTURE_STATUSES).notNull().default('live'),
  deckId: ref('deck_id').references(() => decks.id, { onDelete: 'set null' }),
  currentSlide: int('current_slide').notNull().default(0),
  startedAt: timestamp('started_at').notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  endedAt: timestamp('ended_at'),
  createdAt: createdAt(),
}, t => [
  index('lectures_course_status_idx').on(t.courseId, t.status),
])

/** The slide a lecture was last on in each deck it showed, so switching back resumes there. */
export const lectureDeckSlides = mysqlTable('lecture_deck_slides', {
  lectureId: ref('lecture_id').notNull().references(() => lectures.id, { onDelete: 'cascade' }),
  deckId: ref('deck_id').notNull().references(() => decks.id, { onDelete: 'cascade' }),
  slideIndex: int('slide_index').notNull(),
}, t => [
  primaryKey({ columns: [t.lectureId, t.deckId] }),
])

/**
 * Similar questions of a lecture, shown to the lecturer as one summarised question.
 * Every on-topic or administrative question gets a group (possibly of one), see `server/utils/questionGroups.ts`.
 */
export const questionGroups = mysqlTable('question_groups', {
  id: id(),
  lectureId: ref('lecture_id').notNull().references(() => lectures.id, { onDelete: 'cascade' }),
  /** AI summary of all its questions; null: show the first question's text. */
  summary: varchar('summary', { length: 300 }),
  createdAt: createdAt(),
}, t => [
  index('question_groups_lecture_idx').on(t.lectureId),
])

export const feedbackEvents = mysqlTable('feedback_events', {
  id: id(),
  lectureId: ref('lecture_id').notNull().references(() => lectures.id, { onDelete: 'cascade' }),
  userId: ref('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: mysqlEnum('type', FEEDBACK_TYPES).notNull(),
  /** The deck shown when it was sent: `slideIndex` refers to it (a lecture may switch decks). */
  deckId: ref('deck_id').references(() => decks.id, { onDelete: 'set null' }),
  slideIndex: int('slide_index'),
  text: varchar('text', { length: 500 }),
  answeredAt: timestamp('answered_at'),
  /** Questions only. */
  moderation: mysqlEnum('moderation', QUESTION_MODERATIONS),
  moderationReason: varchar('moderation_reason', { length: 120 }),
  moderationSource: mysqlEnum('moderation_source', MODERATION_SOURCES),
  /** need_example only: the AI example (or the escalation to the lecturer), see `server/utils/examples.ts`. */
  exampleStatus: mysqlEnum('example_status', EXAMPLE_STATUSES),
  exampleText: varchar('example_text', { length: 1000 }),
  /** Short AI-written headline of the example and the concept of the slide it illustrates. */
  exampleTitle: varchar('example_title', { length: 120 }),
  exampleConcept: varchar('example_concept', { length: 120 }),
  exampleSourceKind: mysqlEnum('example_source_kind', EXAMPLE_SOURCE_KINDS),
  exampleSourceTitle: varchar('example_source_title', { length: 300 }),
  /** 1-based. */
  exampleSourceSlide: int('example_source_slide'),
  exampleSourceUrl: varchar('example_source_url', { length: 1000 }),
  exampleReason: mysqlEnum('example_reason', EXAMPLE_ESCALATION_REASONS),
  /** The student asked the lecturer for an example after the AI one (`ready`) did not help. */
  exampleLecturerRequestedAt: timestamp('example_lecturer_requested_at'),
  /** Questions only: the group of similar questions it belongs to (set after moderation). */
  questionGroupId: ref('question_group_id').references(() => questionGroups.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [
  index('feedback_lecture_created_idx').on(t.lectureId, t.createdAt),
  // Reusing an example already found for a slide of the deck (any lecture).
  index('feedback_deck_slide_idx').on(t.deckId, t.slideIndex),
])

export type UserRow = typeof users.$inferSelect
export type CourseRow = typeof courses.$inferSelect
export type DeckRow = typeof decks.$inferSelect
export type DeckIssueRow = typeof deckIssues.$inferSelect
export type LectureRow = typeof lectures.$inferSelect
export type FeedbackEventRow = typeof feedbackEvents.$inferSelect
export type QuestionGroupRow = typeof questionGroups.$inferSelect
