import { createReadStream } from 'node:fs'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import type { Readable } from 'node:stream'

/** Minimal blob storage; the local implementation can be swapped for S3 later. */
export interface BlobStorage {
  put: (key: string, data: Uint8Array) => Promise<void>
  getStream: (key: string) => Promise<Readable | null>
  delete: (key: string) => Promise<void>
}

/** Reads a whole blob into memory, or null if it does not exist. */
export async function readBlob(storage: BlobStorage, key: string): Promise<Uint8Array | null> {
  const stream = await storage.getStream(key)
  if (!stream) return null
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}

export function createLocalStorage(rootDir: string): BlobStorage {
  const root = resolve(rootDir)

  function pathFor(key: string) {
    const path = resolve(root, key)
    const rel = relative(root, path)
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error(`Invalid storage key: ${key}`)
    return path
  }

  return {
    async put(key, data) {
      const path = pathFor(key)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, data)
    },
    async getStream(key) {
      const path = pathFor(key)
      try {
        await stat(path)
      }
      catch {
        return null
      }
      return createReadStream(path)
    },
    async delete(key) {
      await rm(pathFor(key), { force: true })
    },
  }
}

let storage: BlobStorage | undefined

export function useBlobStorage(): BlobStorage {
  storage ??= createLocalStorage(serverConfig().uploadsDir)
  return storage
}

export function deckFileKey(deckId: string) {
  return `decks/${deckId}.pdf`
}
