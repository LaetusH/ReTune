import { fetch } from '@nuxt/test-utils/e2e'
import type { Role } from '../../shared/types/domain'

export interface ApiResponse<T = unknown> {
  status: number
  body: T
  headers: Headers
}

/** `name=value; name2=value2` from a response's Set-Cookie headers. */
export function cookieFrom(res: { headers: Headers }) {
  return res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
}

async function parse(res: Response) {
  const text = await res.text()
  try {
    return JSON.parse(text)
  }
  catch {
    return text
  }
}

/** Fetch helpers that carry a session cookie (or none). */
export function client(cookie = '') {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function request<T = any>(method: string, path: string, body?: unknown, init: RequestInit = {}): Promise<ApiResponse<T>> {
    const headers = new Headers(init.headers)
    if (cookie) headers.set('cookie', cookie)
    let payload = init.body
    if (body !== undefined) {
      headers.set('content-type', 'application/json')
      payload = JSON.stringify(body)
    }
    const res = await fetch(path, { ...init, method, headers, body: payload })
    return { status: res.status, body: await parse(res) as T, headers: res.headers }
  }
  /* eslint-disable @typescript-eslint/no-explicit-any */
  return {
    cookie,
    request,
    get: <T = any>(path: string) => request<T>('GET', path),
    post: <T = any>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
    put: <T = any>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
    patch: <T = any>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
    delete: <T = any>(path: string) => request<T>('DELETE', path),
  }
  /* eslint-enable @typescript-eslint/no-explicit-any */
}
export type Client = ReturnType<typeof client>

/** POST /api/auth/enter, optionally from an existing session. Returns the raw response. */
export async function enter(body: { name: string, role: Role, pin?: string }, cookie = '') {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie
  return fetch('/api/auth/enter', { method: 'POST', headers, body: JSON.stringify(body) })
}

/** Creates (or logs into) a user and returns its session cookie header. */
export async function createSession(name: string, role: Role, pin?: string) {
  const res = await enter({ name, role, pin })
  if (res.status !== 200) throw new Error(`enter failed for ${name}: ${res.status} ${await res.text()}`)
  return cookieFrom(res)
}

/** Creates a user and returns a client carrying its session. */
export async function login(name: string, role: Role, pin?: string) {
  return client(await createSession(name, role, pin))
}

let counter = 0
/** A unique, valid user name (in-memory limits live as long as the server process). */
export function uniqueName(prefix = 'user') {
  counter += 1
  return `${prefix}-${Date.now().toString(36)}-${counter}`.slice(0, 32)
}
