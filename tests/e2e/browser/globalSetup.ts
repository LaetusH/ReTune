import { spawn, execSync } from 'node:child_process'
import { startTestDatabase } from '../../setup/database'
import { startOpenRouterMock } from '../../fixtures/openRouterMock'
import { startWikipediaMock } from '../../fixtures/wikipediaMock'
import { rootDir } from '../../setup/paths'

async function waitForServer(url: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    }
    catch {
      // not up yet
    }
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error(`Server at ${url} did not become ready`)
}

/** Builds the app, starts a test database, the OpenRouter mock and the built server on PLAYWRIGHT_PORT. */
export default async function globalSetup() {
  const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100)

  if (!process.env.PLAYWRIGHT_SKIP_BUILD) {
    execSync('npx nuxt build', { cwd: rootDir, stdio: 'inherit' })
  }

  const db = await startTestDatabase()
  process.env.DATABASE_URL = db.url
  const openRouter = await startOpenRouterMock()
  const wikipedia = await startWikipediaMock()

  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: db.url,
      NUXT_DATABASE_URL: db.url,
      UPLOADS_DIR: './.data/playwright-uploads',
      // AI features on, answered by the local mock.
      NUXT_OPENROUTER_API_KEY: 'test-key',
      NUXT_OPENROUTER_BASE_URL: openRouter.url,
      NUXT_WIKIPEDIA_API_URL: wikipedia.apiUrl,
      NUXT_APP_SECRET: process.env.NUXT_APP_SECRET ?? 'playwright-secret-at-least-32-characters-long',
    },
  })

  await waitForServer(`http://localhost:${port}/api/health`, 90_000)

  return async () => {
    server.kill()
    await wikipedia.stop()
    await openRouter.stop()
    await db.stop()
  }
}
