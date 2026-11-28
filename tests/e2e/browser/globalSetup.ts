import { spawn, execSync } from 'node:child_process'
import { startTestDatabase } from '../../setup/database'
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

/** Builds the app, starts a test database and the built server on PLAYWRIGHT_PORT. */
export default async function globalSetup() {
  const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100)

  if (!process.env.PLAYWRIGHT_SKIP_BUILD) {
    execSync('npx nuxt build', { cwd: rootDir, stdio: 'inherit' })
  }

  const db = await startTestDatabase()
  process.env.DATABASE_URL = db.url

  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: db.url,
      NUXT_DATABASE_URL: db.url,
      UPLOADS_DIR: './.data/playwright-uploads',
      NUXT_APP_SECRET: process.env.NUXT_APP_SECRET ?? 'playwright-secret-at-least-32-characters-long',
    },
  })

  await waitForServer(`http://localhost:${port}/api/health`, 90_000)

  return async () => {
    server.kill()
    await db.stop()
  }
}
