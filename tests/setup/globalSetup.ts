import type { TestProject } from 'vitest/node'
import { buildForE2e } from './build'
import { startTestDatabase } from './database'
import { startOpenRouterMock } from '../fixtures/openRouterMock'
import { startWikipediaMock } from '../fixtures/wikipediaMock'

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
    openRouterMockUrl: string
    wikipediaMockUrl: string
  }
}

export default async function setup(project: TestProject) {
  buildForE2e()
  const db = await startTestDatabase()
  process.env.DATABASE_URL = db.url
  process.env.NUXT_DATABASE_URL = db.url
  process.env.NUXT_APP_SECRET ??= 'test-secret-that-is-at-least-32-characters-long'
  process.env.UPLOADS_DIR ??= './.data/test-uploads'
  // Keeps the oversize-upload test cheap.
  process.env.NUXT_MAX_UPLOAD_MB ??= '1'
  project.provide('databaseUrl', db.url)

  // AI requests never leave the machine: every server talks to the mock. Without a key AI is off;
  // suites opt in with `setupE2e({ ai: true })`.
  const openRouter = await startOpenRouterMock()
  process.env.NUXT_OPENROUTER_BASE_URL = openRouter.url
  process.env.OPENROUTER_BASE_URL = openRouter.url
  process.env.NUXT_OPENROUTER_API_KEY = ''
  process.env.OPENROUTER_API_KEY = ''
  project.provide('openRouterMockUrl', openRouter.url)

  // The web tier of "Need an example" never reaches the real Wikipedia either.
  const wikipedia = await startWikipediaMock()
  process.env.NUXT_WIKIPEDIA_API_URL = wikipedia.apiUrl
  process.env.WIKIPEDIA_API_URL = wikipedia.apiUrl
  project.provide('wikipediaMockUrl', wikipedia.url)

  return async () => {
    await wikipedia.stop()
    await openRouter.stop()
    await db.stop()
  }
}
