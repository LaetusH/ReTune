import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import en from '../../i18n/locales/en.json'
import { ERROR_CODES } from '../../shared/types/errors'
import { DECK_PROOFREAD_STATUSES, DECK_TOPIC_STATUSES, EXAMPLE_ESCALATION_REASONS, EXAMPLE_SOURCE_KINDS, FEEDBACK_TYPES, QUESTION_CATEGORIES, ROLES } from '../../shared/types/domain'

const root = fileURLToPath(new URL('../..', import.meta.url))
const appDir = join(root, 'app')

function hasKey(key: string): boolean {
  let node: unknown = en
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null || !(part in node)) return false
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string'
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return files(path)
    return /\.(vue|ts)$/.test(entry) ? [path] : []
  })
}

/**
 * Dynamic keys (template literals) must be registered here with the values the
 * placeholder can take. An unregistered pattern fails the test.
 */
const dynamicKeys: Record<string, readonly string[]> = {
  'roles.*': ROLES,
  'header.theme.*': ['system', 'light', 'dark'],
  'greeting.roles.*.title': ROLES,
  'greeting.roles.*.description': ROLES,
  'feedback.types.*': FEEDBACK_TYPES,
  'feedback.typesShort.*': FEEDBACK_TYPES,
  'errors.*': ERROR_CODES,
  'slides.topic.status.*': DECK_TOPIC_STATUSES,
  'slides.proofread.status.*': DECK_PROOFREAD_STATUSES,
  'feedback.questions.categories.*': QUESTION_CATEGORIES,
  'feedback.example.sourceKinds.*': EXAMPLE_SOURCE_KINDS,
  'feedback.example.reasons.*': EXAMPLE_ESCALATION_REASONS,
  'feedback.examples.reasons.*': EXAMPLE_ESCALATION_REASONS,
}

const staticKey = /(?<![\w.])\$?t\(\s*'([^']+)'/g
const templateKey = /(?<![\w.])\$?t\(\s*`([^`]+)`/g

describe('i18n', () => {
  const sources = files(appDir).map(path => ({ path: relative(root, path), text: readFileSync(path, 'utf8') }))

  it('scans a meaningful number of keys', () => {
    const count = sources.reduce((n, s) => n + [...s.text.matchAll(staticKey)].length, 0)
    expect(count).toBeGreaterThan(20)
  })

  it('every static key used in app/ exists in en.json', () => {
    const missing: string[] = []
    for (const { path, text } of sources) {
      for (const match of text.matchAll(staticKey)) {
        if (!hasKey(match[1]!)) missing.push(`${path}: ${match[1]}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('every dynamic key is registered and resolves for all enum values', () => {
    const problems: string[] = []
    for (const { path, text } of sources) {
      for (const match of text.matchAll(templateKey)) {
        const pattern = match[1]!.replace(/\$\{[^}]+\}/g, '*')
        const values = dynamicKeys[pattern]
        if (!values) {
          problems.push(`${path}: unregistered dynamic key ${pattern}`)
          continue
        }
        for (const value of values) {
          const key = pattern.replace('*', value)
          if (!hasKey(key)) problems.push(`${path}: ${key}`)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('every ErrorCode has an English translation', () => {
    expect(ERROR_CODES.filter(code => !hasKey(`errors.${code}`))).toEqual([])
  })

  it('every feedback type has an English translation', () => {
    expect(FEEDBACK_TYPES.filter(type => !hasKey(`feedback.types.${type}`))).toEqual([])
  })
})
