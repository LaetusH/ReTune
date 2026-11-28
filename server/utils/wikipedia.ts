/*
 * Web tier of "Need an example": the public MediaWiki API (no key). Only a short, generic topic
 * query leaves the server – never slide text, course details or anything about the student.
 * The API URL comes from configuration only (`WIKIPEDIA_API_URL`), so no SSRF check is needed here.
 */

export const WIKIPEDIA_LANGUAGES = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'pl'] as const
export type WikipediaLanguage = typeof WIKIPEDIA_LANGUAGES[number]

export interface WikipediaArticle {
  title: string
  /** Canonical https URL of the article. */
  url: string
  /** Plain-text extract, capped. */
  text: string
}

export interface WikipediaSearchOptions {
  /** Articles to fetch (best matches first). */
  limit?: number
  timeoutMs?: number
  maxChars?: number
}

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024

export function wikipediaEnabled() {
  return serverConfig().wikipediaApiUrl.trim().toLowerCase() !== 'off'
}

/** Only https article URLs on a Wikipedia host are cited. */
export function isWikipediaArticleUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && /^[a-z-]+(\.m)?\.wikipedia\.org$/.test(url.hostname) && !url.username && !url.port
  }
  catch {
    return false
  }
}

async function apiGet(lang: WikipediaLanguage, params: Record<string, string>, timeoutMs: number): Promise<unknown> {
  const base = serverConfig().wikipediaApiUrl.replace('{lang}', lang)
  const url = new URL(base)
  for (const [key, value] of Object.entries({ ...params, format: 'json', formatversion: '2' })) url.searchParams.set(key, value)
  const res = await fetch(url, {
    headers: { 'user-agent': 'ReTune/1.0 (lecture feedback app)', 'accept': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'error',
  })
  if (!res.ok) throw new Error(`Wikipedia responded ${res.status}`)
  if (Number(res.headers.get('content-length') ?? 0) > MAX_RESPONSE_BYTES) throw new Error('Wikipedia response too large')
  const text = await res.text()
  if (text.length > MAX_RESPONSE_BYTES) throw new Error('Wikipedia response too large')
  return JSON.parse(text)
}

/**
 * Searches Wikipedia and returns the plain-text extracts of the best matches.
 * Throws on network/API failures (callers treat that like "no source").
 */
export async function searchWikipedia(query: string, lang: WikipediaLanguage, options: WikipediaSearchOptions = {}): Promise<WikipediaArticle[]> {
  const { limit = 2, timeoutMs = 5_000, maxChars = 6_000 } = options
  const search = await apiGet(lang, { action: 'query', list: 'search', srsearch: query, srlimit: String(limit), srnamespace: '0' }, timeoutMs) as {
    query?: { search?: Array<{ pageid?: unknown }> }
  }
  const ids = (search.query?.search ?? []).map(r => r.pageid).filter((id): id is number => typeof id === 'number').slice(0, limit)

  const articles: WikipediaArticle[] = []
  // Full extracts are limited to one page per request.
  for (const id of ids) {
    const page = await apiGet(lang, {
      action: 'query',
      prop: 'extracts|info',
      inprop: 'url',
      explaintext: '1',
      exsectionformat: 'plain',
      exlimit: '1',
      pageids: String(id),
    }, timeoutMs) as { query?: { pages?: Array<{ title?: unknown, extract?: unknown, fullurl?: unknown, missing?: unknown }> } }
    const p = page.query?.pages?.[0]
    if (!p || p.missing || typeof p.title !== 'string' || typeof p.extract !== 'string' || !isWikipediaArticleUrl(p.fullurl)) continue
    articles.push({ title: p.title.slice(0, 300), url: p.fullurl, text: p.extract.replace(/\s+/g, ' ').trim().slice(0, maxChars) })
  }
  return articles
}
