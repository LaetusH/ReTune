import type { LookupAddress, LookupOptions } from 'node:dns'
import { lookup as dnsLookup } from 'node:dns'
import { request as httpRequest } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP } from 'node:net'

/*
 * Fetching untrusted URLs (links found in slides) without server-side request forgery:
 * only http(s) on default ports, no credentials, and every address the host name resolves to
 * must be public. The check runs inside the socket's DNS lookup, so a host cannot resolve to a
 * public address for the check and a private one for the connection (DNS rebinding).
 */

function ipv4ToInt(ip: string) {
  return ip.split('.').reduce((n, part) => (n << 8) + Number(part), 0) >>> 0
}

const BLOCKED_V4: Array<[string, number]> = [
  ['0.0.0.0', 8], // "this" network
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local (cloud metadata)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
]

function isPublicIpv4(ip: string) {
  const value = ipv4ToInt(ip)
  return !BLOCKED_V4.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0
    return ((value & mask) >>> 0) === ((ipv4ToInt(base) & mask) >>> 0)
  })
}

/** The eight 16-bit groups of an IPv6 address (with an embedded IPv4 tail), or null. */
function ipv6Groups(ip: string): number[] | null {
  let address = ip.toLowerCase().replace(/%.*$/, '')
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(address)
  if (v4) {
    if (isIP(v4[1]!) !== 4) return null
    const n = ipv4ToInt(v4[1]!)
    address = address.slice(0, -v4[1]!.length) + `${(n >>> 16).toString(16)}:${(n & 0xFFFF).toString(16)}`
  }
  const halves = address.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail].map(g => Number.parseInt(g, 16))
  return groups.length === 8 && groups.every(g => Number.isInteger(g) && g >= 0 && g <= 0xFFFF) ? groups : null
}

function isPublicIpv6(ip: string) {
  const g = ipv6Groups(ip)
  if (!g) return false
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judge the IPv4 address.
  if (g.slice(0, 5).every(x => x === 0) && (g[5] === 0xFFFF || g[5] === 0)) {
    if (g[5] === 0 && g[6] === 0 && (g[7]! <= 1)) return false // :: and ::1
    return isPublicIpv4(`${g[6]! >> 8}.${g[6]! & 0xFF}.${g[7]! >> 8}.${g[7]! & 0xFF}`)
  }
  // Only global unicast (2000::/3), minus ranges that tunnel to or embed other addresses.
  if ((g[0]! & 0xE000) !== 0x2000) return false
  if (g[0] === 0x2001 && g[1]! < 0x0200) return false // Teredo, benchmarking, ORCHID and other IETF ranges
  if (g[0] === 0x2001 && g[1] === 0x0DB8) return false // documentation
  if (g[0] === 0x2002) return false // 6to4
  return true
}

/** False for loopback, private, link-local, CGNAT, multicast, documentation and other non-public addresses. */
export function isPublicAddress(ip: string) {
  const version = isIP(ip)
  if (version === 4) return isPublicIpv4(ip)
  if (version === 6) return isPublicIpv6(ip)
  return false
}

export const PUBLIC_URL_MAX = 1000

/** The parsed URL if it may be fetched: http(s), default port, no credentials, not an obvious local host. */
export function checkPublicUrl(raw: string): URL | null {
  if (raw.length > PUBLIC_URL_MAX) return null
  let url: URL
  try {
    url = new URL(raw)
  }
  catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  if (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')) return null
  // `localhost.` (fully qualified) is the same host as `localhost`.
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase()
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return null
  if (isIP(host)) return isPublicAddress(host) ? url : null
  // A single label ("intranet") is never a public host.
  if (!host.includes('.')) return null
  return url
}

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void

/** `lookup` for http(s).request that refuses any non-public address. */
function publicOnlyLookup(hostname: string, options: LookupOptions, callback: LookupCallback) {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '')
    const list = addresses as LookupAddress[]
    if (!list.length || list.some(a => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error(`Blocked non-public address for ${hostname}`), { code: 'EBLOCKED' }), '')
    }
    if (options.all) return callback(null, list)
    callback(null, list[0]!.address, list[0]!.family)
  })
}

export interface PublicPage {
  /** The URL the content was actually retrieved from (after redirects). */
  url: string
  title: string | null
  text: string
}

export interface FetchPublicPageOptions {
  timeoutMs?: number
  maxBytes?: number
  maxRedirects?: number
  /** Cap for the returned text. */
  maxChars?: number
}

const TEXT_TYPES = /^(text\/html|application\/xhtml\+xml|text\/plain)\b/i
const USER_AGENT = 'ReTune/1.0 (lecture feedback app; fetches links from course slides)'

function get(url: URL, timeoutMs: number): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? httpsRequest : httpRequest)(url, {
      method: 'GET',
      lookup: publicOnlyLookup as never,
      headers: { 'user-agent': USER_AGENT, 'accept': 'text/html,text/plain;q=0.9' },
      timeout: timeoutMs,
    }, resolve)
    request.on('timeout', () => request.destroy(new Error('timeout')))
    request.on('error', reject)
    request.end()
  })
}

/**
 * Fetches a public web page as text (HTML is stripped). Returns null on any failure: invalid or
 * non-public URL, timeout, error status, non-text content, or a body above `maxBytes`.
 */
export async function fetchPublicPage(raw: string, options: FetchPublicPageOptions = {}): Promise<PublicPage | null> {
  const { timeoutMs = 5_000, maxBytes = 512 * 1024, maxRedirects = 3, maxChars = 6_000 } = options
  const deadline = Date.now() + timeoutMs
  let url = checkPublicUrl(raw)
  try {
    for (let hop = 0; url && hop <= maxRedirects; hop++) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) return null
      const res = await get(url, remaining)
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        url = checkPublicUrl(new URL(res.headers.location, url).toString())
        continue
      }
      if (status !== 200 || !TEXT_TYPES.test(res.headers['content-type'] ?? '')) {
        res.resume()
        return null
      }
      if (Number(res.headers['content-length'] ?? 0) > maxBytes) {
        res.destroy()
        return null
      }
      const body = await readCapped(res, maxBytes, deadline)
      if (body === null) return null
      const html = /html/i.test(res.headers['content-type'] ?? '')
      return {
        url: url.toString(),
        title: html ? htmlTitle(body) : null,
        text: (html ? htmlToText(body) : body.replace(/\s+/g, ' ').trim()).slice(0, maxChars),
      }
    }
    return null
  }
  catch {
    return null
  }
}

function readCapped(res: IncomingMessage, maxBytes: number, deadline: number): Promise<string | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = []
    let size = 0
    const timer = setTimeout(() => {
      res.destroy()
      resolve(null)
    }, Math.max(0, deadline - Date.now()))
    res.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > maxBytes) {
        clearTimeout(timer)
        res.destroy()
        resolve(null)
        return
      }
      chunks.push(chunk)
    })
    res.on('end', () => {
      clearTimeout(timer)
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    res.on('error', () => {
      clearTimeout(timer)
      resolve(null)
    })
  })
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' }

function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1]?.toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1))
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ''
    }
    return ENTITIES[entity.toLowerCase()] ?? match
  })
}

export function htmlTitle(html: string): string | null {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
  const clean = title && decodeEntities(title).replace(/\s+/g, ' ').trim()
  return clean ? clean.slice(0, 300) : null
}

/** Visible text of an HTML page (scripts, styles and markup removed). */
export function htmlToText(html: string) {
  const body = html
    .replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
  return decodeEntities(body).replace(/\s+/g, ' ').trim()
}
