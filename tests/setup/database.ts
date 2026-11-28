import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import mysql from 'mysql2/promise'

export const migrationsFolder = fileURLToPath(new URL('../../server/database/migrations', import.meta.url))

export interface TestDatabase {
  url: string
  stop: () => Promise<void>
}

/**
 * Uses TEST_DATABASE_URL when set (CI service container), otherwise starts a
 * MariaDB testcontainer. Applies all migrations before returning.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  let url = process.env.TEST_DATABASE_URL
  let stop = async () => {}

  if (!url) {
    const { MariaDbContainer } = await import('@testcontainers/mariadb')
    const container = await new MariaDbContainer('mariadb:11.8')
      .withDatabase('retune_test')
      .withUsername('retune')
      .withUserPassword('retune')
      .start()
    url = `mysql://retune:retune@${container.getHost()}:${container.getPort()}/retune_test`
    stop = async () => {
      await container.stop()
    }
  }

  const connection = await mysql.createConnection({ uri: url })
  try {
    await migrate(drizzle(connection), { migrationsFolder })
  }
  finally {
    await connection.end()
  }

  return { url, stop }
}

/** Truncates every application table. Use in `beforeEach` of DB-backed tests. */
export async function resetDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is not set; is the e2e globalSetup running?')
  const connection = await mysql.createConnection({ uri: url })
  try {
    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()',
    )
    await connection.query('SET FOREIGN_KEY_CHECKS = 0')
    for (const row of rows.filter(r => !String(r.name).startsWith('__drizzle'))) {
      await connection.query(`TRUNCATE TABLE \`${row.name}\``)
    }
    await connection.query('SET FOREIGN_KEY_CHECKS = 1')
  }
  finally {
    await connection.end()
  }
}
