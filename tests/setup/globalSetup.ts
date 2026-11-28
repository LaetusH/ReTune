import type { TestProject } from 'vitest/node'
import { buildForE2e } from './build'
import { startTestDatabase } from './database'

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
  }
}

export default async function setup(project: TestProject) {
  buildForE2e()
  const db = await startTestDatabase()
  process.env.DATABASE_URL = db.url
  process.env.NUXT_DATABASE_URL = db.url
  process.env.NUXT_APP_SECRET ??= 'test-secret-that-is-at-least-32-characters-long'
  process.env.UPLOADS_DIR ??= './.data/test-uploads'
  project.provide('databaseUrl', db.url)

  return async () => {
    await db.stop()
  }
}
