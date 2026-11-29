import { describe, expect, it } from 'vitest'
import { createFeedbackSchema } from '../../shared/schemas/feedback'
import { zodIssuesToKeys } from '../../shared/utils/validation'

describe('createFeedbackSchema', () => {
  it('drops text for signals', () => {
    expect(createFeedbackSchema.parse({ type: 'too_fast', text: 'ignored' })).toEqual({ type: 'too_fast', text: null })
  })

  it('requires trimmed text for questions', () => {
    expect(createFeedbackSchema.parse({ type: 'question', text: '  Why?  ' })).toEqual({ type: 'question', text: 'Why?' })
    const empty = createFeedbackSchema.safeParse({ type: 'question', text: '   ' })
    expect(empty.success).toBe(false)
    expect(zodIssuesToKeys(empty.error!.issues)).toEqual([{ path: 'text', key: 'validation.question.required' }])
    const long = createFeedbackSchema.safeParse({ type: 'question', text: 'x'.repeat(501) })
    expect(zodIssuesToKeys(long.error!.issues)).toEqual([{ path: 'text', key: 'validation.question.tooLong' }])
  })

  it('rejects unknown types', () => {
    const result = createFeedbackSchema.safeParse({ type: 'boring' })
    expect(zodIssuesToKeys(result.error!.issues)).toEqual([{ path: 'type', key: 'validation.feedback.type' }])
  })

  it('keeps a referenced slide for questions and "Need an example" only', () => {
    expect(createFeedbackSchema.parse({ type: 'question', text: 'Why?', slideIndex: 2 })).toEqual({ type: 'question', text: 'Why?', slideIndex: 2 })
    expect(createFeedbackSchema.parse({ type: 'need_example', slideIndex: 0 })).toEqual({ type: 'need_example', text: null, slideIndex: 0 })
    expect(createFeedbackSchema.parse({ type: 'need_example', slideIndex: null })).toEqual({ type: 'need_example', text: null })
    expect(createFeedbackSchema.parse({ type: 'too_fast', slideIndex: 3 })).toEqual({ type: 'too_fast', text: null })
  })

  it('rejects an invalid referenced slide', () => {
    for (const slideIndex of [-1, 1.5, '2']) {
      const result = createFeedbackSchema.safeParse({ type: 'need_example', slideIndex })
      expect(zodIssuesToKeys(result.error!.issues)).toEqual([{ path: 'slideIndex', key: 'validation.slide.index' }])
    }
  })
})
