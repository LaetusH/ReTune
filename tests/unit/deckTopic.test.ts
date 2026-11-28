import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { buildDeckTopicPrompt, DECK_PROMPT_MAX_CHARS, deckTopicReplySchema, TOPIC_KEYWORDS_MAX, toDeckTopic } from '../../server/utils/deckTopic'
import { AiError, parseJsonReply } from '../../server/utils/openRouter'

const completion = (content: unknown) => ({ choices: [{ message: { content } }] })

describe('parseJsonReply', () => {
  const schema = z.object({ ok: z.boolean() })

  it('parses plain and fenced JSON', () => {
    expect(parseJsonReply(completion('{"ok":true}'), schema)).toEqual({ ok: true })
    expect(parseJsonReply(completion('```json\n{"ok":false}\n```'), schema)).toEqual({ ok: false })
  })

  it('throws AiError for missing content, non-JSON and schema mismatches', () => {
    expect(() => parseJsonReply(null, schema)).toThrow(AiError)
    expect(() => parseJsonReply({ error: { message: 'x' } }, schema)).toThrow(AiError)
    expect(() => parseJsonReply(completion('nope'), schema)).toThrow(AiError)
    expect(() => parseJsonReply(completion('{"ok":"yes"}'), schema)).toThrow(AiError)
  })
})

describe('buildDeckTopicPrompt', () => {
  it('lists course, deck and non-empty slides with their numbers', () => {
    const prompt = buildDeckTopicPrompt({ courseTitle: 'Algorithms', deckTitle: 'Week 3', pages: ['Trees', '', 'AVL rotations'] })
    expect(prompt).toContain('Course: Algorithms\nDeck: Week 3')
    expect(prompt).toContain('--- Slide 1 ---\nTrees')
    expect(prompt).not.toContain('--- Slide 2 ---')
    expect(prompt).toContain('--- Slide 3 ---\nAVL rotations')
  })

  it('caps long slides and the total length', () => {
    const pages = Array.from({ length: 100 }, () => 'x'.repeat(5_000))
    const prompt = buildDeckTopicPrompt({ courseTitle: 'C', deckTitle: 'D', pages })
    expect(prompt.length).toBeLessThan(DECK_PROMPT_MAX_CHARS + 200)
    expect(prompt).toContain('remaining slides omitted')
    expect(prompt).not.toContain('x'.repeat(2_001))
  })
})

describe('deck topic reply', () => {
  it('trims, de-duplicates and caps keywords', () => {
    const keywords = [' Graphs ', 'Graphs', '', ...Array.from({ length: 20 }, (_, i) => `k${i}`)]
    const parsed = deckTopicReplySchema.parse({ summary: '  About graphs. ', keywords })
    expect(parsed.summary).toBe('About graphs.')
    expect(parsed.keywords[0]).toBe('Graphs')
    expect(parsed.keywords).toHaveLength(TOPIC_KEYWORDS_MAX)
    expect(new Set(parsed.keywords).size).toBe(parsed.keywords.length)
  })

  it('rejects an empty summary', () => {
    expect(deckTopicReplySchema.safeParse({ summary: ' ', keywords: [] }).success).toBe(false)
  })

  it('maps the columns to a DeckTopic', () => {
    const revisions = { topicRevision: 1, revision: 1 }
    expect(toDeckTopic({ topicStatus: 'ready', topicSummary: 'S', topicKeywords: 'a\nb', ...revisions })).toEqual({ status: 'ready', summary: 'S', keywords: ['a', 'b'], outdated: false })
    expect(toDeckTopic({ topicStatus: 'disabled', topicSummary: null, topicKeywords: null, ...revisions })).toEqual({ status: 'disabled', summary: null, keywords: [], outdated: false })
    // A corrected file was uploaded after the analysis.
    expect(toDeckTopic({ topicStatus: 'ready', topicSummary: 'S', topicKeywords: null, topicRevision: 1, revision: 2 }).outdated).toBe(true)
  })
})
