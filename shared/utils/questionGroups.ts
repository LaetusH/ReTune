import type { FeedbackEvent, QuestionCategory } from '../types/domain'
import type { QuestionVisibility } from './questionModeration'
import { questionVisibility } from './questionModeration'

/**
 * Grouped and summarised: everything except spam (low-value questions too, so "show all" stays short).
 * Spam stays single: summarising memes and trolling would only give them a voice.
 */
export const GROUPED_CATEGORIES: readonly QuestionCategory[] = ['useful', 'administrative', 'low_value']

export function isGroupedCategory(moderation: string | null): moderation is QuestionCategory {
  return GROUPED_CATEGORIES.includes(moderation as QuestionCategory)
}

/* ---------- Word-overlap similarity (fallback without AI) ---------- */

/** Words that say nothing about what is asked (English and German). */
const STOP_WORDS = new Set(`
a about again also am an and any are as at be been but by can could did do does doing don for from get got had has
have how i if in into is it its just me mean means more my no not now of on once one or our please really repeat
same say should so some still than that the their them then there these they this those to too understand
us very was we were what when where which who why will with would you your yes
again explain explained exactly example
aber als also am an auch auf aus bei bin bis bitte da das dass dem den der des die doch du ein eine einem einen einer
es für gibt hat ich ihr im in ist ja kann können man mir mit nach nicht noch nochmal nur oder sein sich sie sind so
über um und uns von war warum was wie wieso wir wird wo zu zum zur erklären erklärt genau beispiel
`.split(/\s+/).filter(Boolean))

/** Lower-cased content words (stop words and very short words dropped, a plural -s stripped, not from -is/-us/-ss). */
export function questionTerms(text: string): Set<string> {
  const terms = new Set<string>()
  for (const word of text.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (word.length < 3 || STOP_WORDS.has(word)) continue
    terms.add(word.length > 4 && /[^siu]s$/.test(word) ? word.slice(0, -1) : word)
  }
  return terms
}

/** Jaccard similarity of the content words, 0..1 (0 if either has none). */
export function questionSimilarity(a: string, b: string): number {
  const x = questionTerms(a)
  const y = questionTerms(b)
  if (!x.size || !y.size) return 0
  let shared = 0
  for (const term of x) if (y.has(term)) shared++
  return shared / (x.size + y.size - shared)
}

/** Near-identical questions only: the fallback must not merge different concerns. */
export const SIMILARITY_THRESHOLD = 0.5

/** The candidate whose most similar question is at least `SIMILARITY_THRESHOLD` alike, or null. */
export function bestLexicalMatch<T extends { questions: readonly string[] }>(text: string, candidates: readonly T[]): T | null {
  let best: T | null = null
  let bestScore = 0
  for (const candidate of candidates) {
    for (const question of candidate.questions) {
      const score = questionSimilarity(text, question)
      if (score > bestScore) {
        bestScore = score
        best = candidate
      }
    }
  }
  return bestScore >= SIMILARITY_THRESHOLD ? best : null
}

/* ---------- Lecturer view ---------- */

export interface QuestionGroupView {
  /** Group id, or the question id for a question without a group (pending, spam). */
  key: string
  groupId: string | null
  /** Oldest first. The first one is the representative (used for moderation notes and actions). */
  questions: FeedbackEvent[]
  /** What the lecturer reads: the AI summary for several questions, otherwise the (first) question. */
  text: string
  /** `text` is an AI summary of several questions. */
  summarised: boolean
  /** Distinct students who asked. */
  students: number
  /** At least one question is unanswered. */
  open: boolean
  visibility: QuestionVisibility
  /** Distinct slides (0-based `index` in the deck `deckId`), ordered by deck, then index. */
  slides: SlideReference[]
  firstAskedAt: string
  /** When the group last got a question ("newest on top" among equally asked groups). */
  lastAskedAt: string
  /** Latest answer of an answered group; null while open. */
  answeredAt: string | null
}

/** A slide feedback refers to: `index` (0-based) of the deck `deckId` (null: none recorded). */
export interface SlideReference {
  deckId: string | null
  index: number
}

function distinctSlides(events: readonly Pick<FeedbackEvent, 'deckId' | 'slideIndex'>[]): SlideReference[] {
  const byKey = new Map<string, SlideReference>()
  for (const { deckId, slideIndex } of events) {
    if (slideIndex !== null) byKey.set(`${deckId ?? ''}:${slideIndex}`, { deckId, index: slideIndex })
  }
  return [...byKey.values()].sort((a, b) => (a.deckId ?? '').localeCompare(b.deckId ?? '') || a.index - b.index)
}

/**
 * Groups questions by `questionGroupId` and orders them for the lecturer: open groups first, then by
 * number of students asking (most first), then newest first (by the group's latest question).
 */
export function buildQuestionGroups(
  questions: readonly FeedbackEvent[],
  summaries: Readonly<Record<string, string | null>>,
  now: number,
): QuestionGroupView[] {
  const byKey = new Map<string, FeedbackEvent[]>()
  for (const question of questions) {
    const key = question.questionGroupId ?? question.id
    const members = byKey.get(key)
    if (members) members.push(question)
    else byKey.set(key, [question])
  }

  const views: QuestionGroupView[] = []
  for (const [key, members] of byKey) {
    members.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const first = members[0]!
    const answered = members.every(q => q.answeredAt)
    const summary = first.questionGroupId && members.length > 1 ? summaries[first.questionGroupId] ?? null : null
    views.push({
      key,
      groupId: first.questionGroupId,
      questions: members,
      text: summary ?? first.text ?? '',
      summarised: summary !== null,
      students: new Set(members.map(q => q.userId)).size,
      open: !answered,
      visibility: questionVisibility(first, now),
      slides: distinctSlides(members),
      firstAskedAt: first.createdAt,
      lastAskedAt: members.at(-1)!.createdAt,
      answeredAt: answered ? members.map(q => q.answeredAt!).sort().at(-1)! : null,
    })
  }

  return views.sort((a, b) => {
    if (a.open !== b.open) return a.open ? -1 : 1
    return b.students - a.students
      || b.questions.length - a.questions.length
      || b.lastAskedAt.localeCompare(a.lastAskedAt)
  })
}
