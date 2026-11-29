import { z } from 'zod'
import type { DeckTopic, DeckTopicStatus } from '../../shared/types/domain'
import type { DeckRow } from '../database/schema'

/** Budget for the slide text sent to the model (roughly 10k tokens). */
export const DECK_PROMPT_MAX_CHARS = 40_000
const PAGE_MAX_CHARS = 2_000
export const TOPIC_SUMMARY_MAX = 1_000
export const TOPIC_KEYWORDS_MAX = 10
const KEYWORD_MAX = 40

export const DECK_TOPIC_SYSTEM_PROMPT = [
  'You analyse the slides of a university lecture.',
  'You get the course title, the deck title and the extracted text of each slide.',
  'Describe what the lecture covers: the overall topic, the main concepts and what students should learn.',
  'Write in the language of the slides.',
  'Reply with JSON: "summary" (2–4 sentences, at most 600 characters) and',
  `"keywords" (3–${TOPIC_KEYWORDS_MAX} short key topics or terms, most important first).`,
].join(' ')

export const deckTopicJsonSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    keywords: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'keywords'],
  additionalProperties: false,
}

/** Validates the reply and trims it to what the columns hold. */
export const deckTopicReplySchema = z.object({
  summary: z.string().trim().min(1).transform(s => s.slice(0, TOPIC_SUMMARY_MAX)),
  keywords: z.array(z.string()).transform(list => [...new Set(
    list.map(k => k.trim().slice(0, KEYWORD_MAX)).filter(Boolean),
  )].slice(0, TOPIC_KEYWORDS_MAX)),
})

/** Slide texts with page markers, each page and the total capped. Empty pages are skipped. */
export function buildDeckTopicPrompt(input: { courseTitle: string, deckTitle: string, pages: string[] }) {
  const header = `Course: ${input.courseTitle}\nDeck: ${input.deckTitle}\n`
  let body = ''
  for (const [i, text] of input.pages.entries()) {
    if (!text) continue
    const chunk = `\n--- Slide ${i + 1} ---\n${text.slice(0, PAGE_MAX_CHARS)}\n`
    if (body.length + chunk.length > DECK_PROMPT_MAX_CHARS) {
      body += '\n[…remaining slides omitted]\n'
      break
    }
    body += chunk
  }
  return header + body
}

/** Below this many characters of slide text there is nothing to analyse (e.g. scanned slides). */
const MIN_TEXT_CHARS = 20

export interface DeckTopicColumns {
  topicStatus: DeckTopicStatus
  topicSummary: string | null
  topicKeywords: string | null
}

/** Extracts the slide text and asks the model for the topic. Never throws: failures become a status. */
export async function analyseDeckTopic(pdf: Uint8Array, context: { courseTitle: string, deckTitle: string }): Promise<DeckTopicColumns> {
  const none = { topicSummary: null, topicKeywords: null }
  if (!aiEnabled()) return { topicStatus: 'disabled', ...none }

  const pages = await extractPdfText(pdf)
  if (!pages || pages.join('').length < MIN_TEXT_CHARS) return { topicStatus: 'no_text', ...none }

  try {
    const reply = await completeJson({
      name: 'deck_topic',
      system: DECK_TOPIC_SYSTEM_PROMPT,
      user: buildDeckTopicPrompt({ ...context, pages }),
      jsonSchema: deckTopicJsonSchema,
      schema: deckTopicReplySchema,
      // Reasoning models spend hidden tokens from this budget too.
      maxTokens: 1_500,
      timeoutMs: 30_000,
    })
    return { topicStatus: 'ready', topicSummary: reply.summary, topicKeywords: reply.keywords.join('\n') || null }
  }
  catch (error) {
    console.warn(`[deck-topic] analysis failed: ${(error as Error).message}`)
    return { topicStatus: 'failed', ...none }
  }
}

export function toDeckTopic(deck: Pick<DeckRow, 'topicStatus' | 'topicSummary' | 'topicKeywords' | 'topicRevision' | 'revision'>): DeckTopic {
  return {
    status: deck.topicStatus,
    summary: deck.topicSummary,
    keywords: deck.topicKeywords?.split('\n').filter(Boolean) ?? [],
    outdated: deck.topicRevision < deck.revision,
  }
}
