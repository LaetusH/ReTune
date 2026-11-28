import { describe, expect, it } from 'vitest'
import { deckProofreadReplySchema, issueKey, normaliseIssues, PROOFREAD_MAX_ISSUES } from '../../server/utils/deckProofread'

const pages = ['Binary search teh tree', 'Complexity: O(n) for lookups', 'Summary']
const reply = (issues: unknown[]) => deckProofreadReplySchema.parse({ issues })
const issue = (overrides: Record<string, unknown> = {}) => ({ slide: 1, kind: 'typo', excerpt: 'teh', suggestion: 'the', explanation: 'Spelling', ...overrides })

describe('deckProofreadReplySchema', () => {
  it('collapses whitespace and caps the texts', () => {
    const [parsed] = reply([issue({ excerpt: '  teh \n tree ', explanation: 'x'.repeat(500) })]).issues
    expect(parsed!.excerpt).toBe('teh tree')
    expect(parsed!.explanation).toHaveLength(300)
  })

  it('rejects unknown kinds', () => {
    expect(() => reply([issue({ kind: 'style' })])).toThrow()
  })
})

describe('normaliseIssues', () => {
  it('converts slide numbers and empty fields', () => {
    expect(normaliseIssues(reply([issue({ explanation: '' })]), pages)).toEqual([
      { slideIndex: 0, kind: 'typo', excerpt: 'teh', suggestion: 'the', explanation: null },
    ])
    const [content] = normaliseIssues(reply([issue({ slide: 2, kind: 'content', excerpt: 'O(n)', suggestion: '' })]), pages)
    expect(content).toMatchObject({ slideIndex: 1, kind: 'content', suggestion: null })
  })

  it('moves an issue to the slide that contains the excerpt', () => {
    expect(normaliseIssues(reply([issue({ slide: 3 })]), pages)[0]!.slideIndex).toBe(0)
  })

  it('drops invented typos, no-ops and duplicates, but keeps unlocated content notes', () => {
    const result = normaliseIssues(reply([
      issue({ excerpt: 'wrod', suggestion: 'word' }),
      issue({ suggestion: 'teh' }),
      issue(),
      issue({ slide: 1, excerpt: 'TEH' }),
      issue(),
      issue({ slide: 2, kind: 'content', excerpt: 'lookups take linear time', suggestion: '' }),
      issue({ slide: 9, kind: 'content', excerpt: 'nowhere' }),
    ]), pages)
    expect(result.map(i => [i.slideIndex, i.excerpt])).toEqual([[0, 'teh'], [0, 'TEH'], [1, 'lookups take linear time']])
  })

  it('sorts by slide and caps the number of issues', () => {
    const many = Array.from({ length: PROOFREAD_MAX_ISSUES + 10 }, (_, i) => issue({ suggestion: `the${i}` }))
    expect(normaliseIssues(reply(many), pages)).toHaveLength(PROOFREAD_MAX_ISSUES)
    const sorted = normaliseIssues(reply([issue({ slide: 2, kind: 'content', excerpt: 'O(n)' }), issue()]), pages)
    expect(sorted.map(i => i.slideIndex)).toEqual([0, 1])
  })
})

describe('issueKey', () => {
  it('ignores case and the slide', () => {
    expect(issueKey({ excerpt: 'Teh', suggestion: 'The' })).toBe(issueKey({ excerpt: 'teh', suggestion: 'the' }))
    expect(issueKey({ excerpt: 'teh', suggestion: null })).not.toBe(issueKey({ excerpt: 'teh', suggestion: 'the' }))
  })
})
