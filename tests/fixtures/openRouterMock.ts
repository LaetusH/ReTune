import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

/** A chat completion request as the mock received it. */
export interface MockChatRequest {
  authorization: string | undefined
  model: string
  messages: Array<{ role: string, content: string }>
  response_format?: { type: string, json_schema?: { name: string } }
}

/** Markers in the prompt that make the mock misbehave. */
export const MOCK_FAIL = 'MOCK_FAIL'
export const MOCK_GARBAGE = 'MOCK_GARBAGE'

function reply(content: string) {
  return { id: 'mock', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

/** Deterministic answers derived from the prompt, so tests can check what was sent. */
function answer(request: MockChatRequest): { status: number, body: unknown } {
  const prompt = request.messages.find(m => m.role === 'user')?.content ?? ''
  if (prompt.includes(MOCK_FAIL)) return { status: 500, body: { error: { message: 'mock failure' } } }
  if (prompt.includes(MOCK_GARBAGE)) return { status: 200, body: reply('this is not json') }

  switch (request.response_format?.json_schema?.name) {
    case 'deck_topic': {
      const firstSlide = /--- Slide \d+ ---\n(.*)/.exec(prompt)?.[1]?.trim() ?? ''
      // Fenced on purpose: the client must cope with Markdown around the JSON.
      return { status: 200, body: reply(`\`\`\`json\n${JSON.stringify({ summary: `Slides about ${firstSlide}`, keywords: ['Mock', ' Mock ', firstSlide] })}\n\`\`\``) }
    }
    default:
      return { status: 400, body: { error: { message: 'unknown schema' } } }
  }
}

/**
 * Minimal OpenRouter stand-in for e2e tests (`POST /chat/completions`).
 * `GET /__requests` lists the received requests, `DELETE /__requests` clears them.
 */
export async function startOpenRouterMock() {
  const requests: MockChatRequest[] = []
  const server = createServer(async (req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (req.url === '/__requests') {
      if (req.method === 'DELETE') requests.length = 0
      return send(200, requests)
    }
    if (req.method !== 'POST' || req.url !== '/chat/completions') return send(404, { error: { message: 'not found' } })

    let raw = ''
    for await (const chunk of req) raw += chunk
    const request = { ...JSON.parse(raw), authorization: req.headers.authorization } as MockChatRequest
    requests.push(request)
    const { status, body } = answer(request)
    send(status, body)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    stop: () => new Promise<void>(resolve => server.close(() => resolve())),
  }
}

/** Test side: the requests the mock received so far. */
export async function mockRequests(mockUrl: string): Promise<MockChatRequest[]> {
  return (await fetch(`${mockUrl}/__requests`)).json()
}

export async function clearMockRequests(mockUrl: string) {
  await fetch(`${mockUrl}/__requests`, { method: 'DELETE' })
}
