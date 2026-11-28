import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

/** Articles the mock knows, by page id. `Stub` is too short to be a usable source. */
const PAGES: Record<number, { title: string, extract: string }> = {
  1: {
    title: 'Photosynthesis',
    extract: `Photosynthesis is the process by which plants, algae and some bacteria convert light energy into chemical energy. ${'It takes place in the chloroplasts and uses carbon dioxide and water. '.repeat(5)}EXAMPLE: a leaf in sunlight turns carbon dioxide and water into glucose and releases oxygen.`,
  },
  2: { title: 'Stub', extract: 'A stub.' },
}

/** `MOCKFAIL` in the search query makes the API fail. */
export const WIKI_FAIL = 'MOCKFAIL'

export interface WikiRequest {
  /** Path including the language prefix, e.g. `/en/w/api.php`. */
  path: string
  params: Record<string, string>
}

/**
 * MediaWiki API stand-in (`GET /{lang}/w/api.php`) for e2e tests. Any other GET path is recorded
 * too (to prove that blocked links are never fetched). `GET /__requests` lists, `DELETE` clears.
 */
export async function startWikipediaMock() {
  const requests: WikiRequest[] = []
  const server = createServer((req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const url = new URL(req.url ?? '/', 'http://mock')
    if (url.pathname === '/__requests') {
      if (req.method === 'DELETE') requests.length = 0
      return send(200, requests)
    }
    const params = Object.fromEntries(url.searchParams)
    requests.push({ path: url.pathname, params })
    const lang = /^\/([a-z]+)\/w\/api\.php$/.exec(url.pathname)?.[1]
    if (!lang) return send(404, { error: 'not found' })

    if (params.list === 'search') {
      const query = params.srsearch ?? ''
      if (query.includes(WIKI_FAIL)) return send(500, { error: 'mock failure' })
      const ids = Object.entries(PAGES).filter(([, p]) => query.toLowerCase().includes(p.title.toLowerCase())).map(([id]) => Number(id))
      return send(200, { query: { search: ids.map(pageid => ({ pageid, title: PAGES[pageid]!.title })) } })
    }
    if (params.prop?.includes('extracts')) {
      const id = Number(params.pageids)
      const page = PAGES[id]
      if (!page) return send(200, { query: { pages: [{ pageid: id, missing: true }] } })
      const fullurl = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title)}`
      return send(200, { query: { pages: [{ pageid: id, title: page.title, extract: page.extract, fullurl }] } })
    }
    send(400, { error: 'unsupported' })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const url = `http://127.0.0.1:${port}`
  return {
    url,
    /** Value for `WIKIPEDIA_API_URL`. */
    apiUrl: `${url}/{lang}/w/api.php`,
    stop: () => new Promise<void>(resolve => server.close(() => resolve())),
  }
}

export async function wikiRequests(mockUrl: string): Promise<WikiRequest[]> {
  return (await fetch(`${mockUrl}/__requests`)).json()
}

export async function clearWikiRequests(mockUrl: string) {
  await fetch(`${mockUrl}/__requests`, { method: 'DELETE' })
}
