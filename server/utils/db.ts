import { drizzle } from 'drizzle-orm/mysql2'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import * as schema from '../database/schema'

export { schema }
export type Database = MySql2Database<typeof schema>

let pool: mysql.Pool | undefined
let database: Database | undefined
let ready: Promise<void> = Promise.resolve()

export function getPool() {
  pool ??= mysql.createPool({
    uri: serverConfig().databaseUrl,
    connectionLimit: 10,
    // Keep datetimes in UTC on both ends.
    timezone: 'Z',
  })
  return pool
}

/** The shared Drizzle instance. */
export function useDb(): Database {
  database ??= drizzle(getPool(), { schema, mode: 'default' })
  return database
}

/** Set by the migrate plugin; requests wait for it (see server/middleware/0.db-ready.ts). */
export function setDbReady(promise: Promise<void>) {
  ready = promise
}

export function whenDbReady() {
  return ready
}

/**
 * MariaDB asks to restart a transaction on a deadlock, or (11.8, `innodb_snapshot_isolation`) when a
 * row it locks changed after its read snapshot, e.g. a deck updated by a background check while a
 * lecture referencing it is inserted.
 */
const RETRYABLE_TX_ERRORS = new Set(['ER_LOCK_DEADLOCK', 'ER_CHECKREAD'])

export function isRetryableTxError(error: unknown) {
  for (let e = error as { code?: string, cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code && RETRYABLE_TX_ERRORS.has(e.code)) return true
  }
  return false
}

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** `useDb().transaction(fn)`, restarted (up to `attempts` times) on retryable errors. */
export async function retryTransaction<T>(fn: (tx: Transaction) => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await useDb().transaction(fn)
    }
    catch (error) {
      if (attempt >= attempts || !isRetryableTxError(error)) throw error
    }
  }
}
