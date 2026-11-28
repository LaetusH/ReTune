import { isAbsolute, resolve } from 'node:path'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/mysql2/migrator'

const RETRY_FOR_MS = 30_000

async function waitForDatabase() {
  const deadline = Date.now() + RETRY_FOR_MS
  for (;;) {
    try {
      await useDb().execute(sql`SELECT 1`)
      return
    }
    catch (error) {
      if (Date.now() > deadline) throw error
      await new Promise(r => setTimeout(r, 1000))
    }
  }
}

async function runMigrations() {
  const dir = serverConfig().migrationsDir
  const migrationsFolder = isAbsolute(dir) ? dir : resolve(process.cwd(), dir)
  await waitForDatabase()
  await migrate(useDb(), { migrationsFolder })
  console.info(`[migrate] Migrations applied from ${migrationsFolder}`)
  await resetStaleProofreads()
}

export default defineNitroPlugin(() => {
  const promise = runMigrations().catch((error) => {
    console.error('[migrate] Failed to migrate the database', error)
    // Without a schema the app is useless; let the orchestrator restart us.
    process.exit(1)
  })
  setDbReady(promise)
})
