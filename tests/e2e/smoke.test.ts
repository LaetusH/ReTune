import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { $fetch, setup } from '@nuxt/test-utils/e2e'

describe('e2e project', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('../..', import.meta.url)),
    server: true,
    build: true,
  })

  it('serves the greeting page', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('ReTune')
  })
})
