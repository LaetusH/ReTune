import { spawn, execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('../../..', import.meta.url))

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

export default async function globalSetup() {
  const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100)

  if (!process.env.PLAYWRIGHT_SKIP_BUILD) {
    execSync('npx nuxt build', { cwd: rootDir, stdio: 'inherit' })
  }

  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: String(port),
      NUXT_APP_SECRET: process.env.NUXT_APP_SECRET ?? 'playwright-secret-at-least-32-characters-long',
    },
  })

  await waitForServer(`http://localhost:${port}/`, 60_000)

  return async () => {
    server.kill()
  }
}
