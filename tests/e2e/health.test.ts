import { describe, expect, it } from 'vitest'
import { $fetch } from '@nuxt/test-utils/e2e'
import { setupE2e } from '../setup/e2e'

describe('GET /api/health', async () => {
  await setupE2e()

  it('returns ok after querying the database', async () => {
    expect(await $fetch('/api/health')).toEqual({ ok: true })
  })
})
