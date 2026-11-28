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
