import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

/** A chat completion request as the mock received it. */
export interface MockChatRequest {
  authorization: string | undefined
  model: string
  max_tokens?: number
  messages: Array<{ role: string, content: string }>
  response_format?: { type: string, json_schema?: { name: string } }
}

/** Markers in the prompt that make the mock misbehave. */
export const MOCK_FAIL = 'MOCK_FAIL'
export const MOCK_GARBAGE = 'MOCK_GARBAGE'
/**
 * The first request with this prompt is cut off like a reasoning model out of `max_tokens`
 * (`finish_reason: length`, partial JSON); later identical requests are answered normally.
 */
export const MOCK_CUTOFF_ONCE = 'MOCK_CUTOFF_ONCE'
const cutOffPrompts = new Set<string>()
/** Delays the answer, e.g. to observe a pending question. */
export const MOCK_SLOW = 'MOCK_SLOW'
export const MOCK_SLOW_MS = 1_500
/** Example generation: a source containing this marker yields an example built from the text after it. */
export const MOCK_EXAMPLE = 'EXAMPLE:'
/** Example review: an example containing this word is rejected. */
export const MOCK_REJECT = 'REJECT'
/** Example generation: `QUERY: <word>` in the topic becomes the search query. */
export const MOCK_QUERY = 'QUERY:'

function reply(content: string) {
  return { id: 'mock', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

/** Deterministic answers derived from the prompt, so tests can check what was sent. */
function answer(request: MockChatRequest): { status: number, body: unknown, delayMs?: number } {
  const prompt = request.messages.find(m => m.role === 'user')?.content ?? ''
  if (prompt.includes(MOCK_FAIL)) return { status: 500, body: { error: { message: 'mock failure' } } }
  if (prompt.includes(MOCK_GARBAGE)) return { status: 200, body: reply('this is not json') }
  if (prompt.includes(MOCK_CUTOFF_ONCE) && !cutOffPrompts.has(prompt)) {
    cutOffPrompts.add(prompt)
    return { status: 200, body: { id: 'mock', choices: [{ index: 0, message: { role: 'assistant', content: '{"category":"spam","' }, finish_reason: 'length' }] } }
  }

  switch (request.response_format?.json_schema?.name) {
    case 'deck_topic': {
      const firstSlide = /--- Slide \d+ ---\n(.*)/.exec(prompt)?.[1]?.trim() ?? ''
      // Fenced on purpose: the client must cope with Markdown around the JSON.
      return { status: 200, body: reply(`\`\`\`json\n${JSON.stringify({ summary: `Slides about ${firstSlide}`, keywords: ['Mock', ' Mock ', firstSlide] })}\n\`\`\``) }
    }
    case 'deck_proofread': {
      // Per slide: "teh" → typo, "2 + 2 = 5" → content note. One invented excerpt the server must drop.
      const issues: unknown[] = [{ slide: 1, kind: 'typo', excerpt: 'invented wrod', suggestion: 'invented word', explanation: 'Not on any slide' }]
      for (const [, slide, text] of prompt.matchAll(/--- Slide (\d+) ---\n(.*)/g)) {
        if (text!.includes('teh')) issues.push({ slide: Number(slide), kind: 'typo', excerpt: 'teh', suggestion: 'the', explanation: 'Spelling' })
        if (text!.includes('2 + 2 = 5')) issues.push({ slide: Number(slide), kind: 'content', excerpt: '2 + 2 = 5', suggestion: '2 + 2 = 4', explanation: 'Wrong sum' })
      }
      return { status: 200, body: reply(JSON.stringify({ issues })), delayMs: prompt.includes(MOCK_SLOW) ? MOCK_SLOW_MS : 0 }
    }
    case 'question_moderation': {
      // Question words decide: "meme"/"lol" → spam, "pizza" → low value, "exam" → administrative, else useful.
      const question = /<question>([\s\S]*)<\/question>/.exec(prompt)?.[1] ?? ''
      const result = /meme|lol/i.test(question)
        ? { category: 'spam', reason: 'Meme' }
        : /pizza/i.test(question)
          ? { category: 'low_value', reason: 'Off-topic' }
          : /exam/i.test(question)
            ? { category: 'administrative', reason: 'Exam organisation' }
            : { category: 'useful', reason: 'Question about the lecture' }
      return { status: 200, body: reply(JSON.stringify(result)), delayMs: question.includes(MOCK_SLOW) ? MOCK_SLOW_MS : 0 }
    }
    case 'question_grouping': {
      // The first group with a question sharing a word of 5+ letters matches; the summary names that word.
      const groups = [...prompt.matchAll(/<group id="([^"]+)">([\s\S]*?)<\/group>/g)]
      const question = /New question:\n<question>([\s\S]*?)<\/question>/.exec(prompt)?.[1] ?? ''
      const words = new Set(question.toLowerCase().match(/\p{L}{5,}/gu) ?? [])
      for (const [, id, body] of groups) {
        const count = (body!.match(/<question>/g) ?? []).length + 1
        const shared = (body!.toLowerCase().match(/\p{L}{5,}/gu) ?? []).find(word => words.has(word))
        if (shared) return { status: 200, body: reply(JSON.stringify({ group: id, summary: `Summary of ${count} questions about ${shared}` })) }
      }
      return { status: 200, body: reply(JSON.stringify({ group: 'none', summary: '' })), delayMs: question.includes(MOCK_SLOW) ? MOCK_SLOW_MS : 0 }
    }
    case 'question_group_summary': {
      const count = (prompt.match(/<question>/g) ?? []).length
      return { status: 200, body: reply(JSON.stringify({ summary: `Resummary of ${count} questions` })) }
    }
    case 'example_generation': {
      // The first source with an EXAMPLE: marker is used, skipping examples listed in <avoid>;
      // the query comes from `QUERY: word` in the topic.
      const topic = /<topic>([\s\S]*?)<\/topic>/.exec(prompt)?.[1] ?? ''
      const avoid = /<avoid>([\s\S]*?)<\/avoid>/.exec(prompt)?.[1] ?? ''
      const searchQuery = new RegExp(`${MOCK_QUERY}\\s*(\\w+)`).exec(topic)?.[1] ?? ''
      for (const [, id, text] of prompt.matchAll(/<source id="([^"]+)">([\s\S]*?)<\/source>/g)) {
        const at = text!.indexOf(MOCK_EXAMPLE)
        if (at === -1) continue
        const example = `For instance: ${text!.slice(at + MOCK_EXAMPLE.length).trim().split(/\s+/).slice(0, 25).join(' ')}`
        if (avoid.includes(example)) continue
        // Headline: "Example from S2"; concept: the word before the marker, quoted (the server strips quotes).
        const concept = `"${text!.slice(0, at).trim().split(/\s+/).at(-1) ?? ''}"`
        return { status: 200, body: reply(JSON.stringify({ found: true, example, title: `Example from ${id}`, concept, sourceId: id, searchQuery, searchLanguage: 'en' })) }
      }
      return { status: 200, body: reply(JSON.stringify({ found: false, example: '', title: '', concept: '', sourceId: '', searchQuery, searchLanguage: 'en' })) }
    }
    case 'example_review': {
      const example = /<example>([\s\S]*?)<\/example>/.exec(prompt)?.[1] ?? ''
      const supported = !example.includes(MOCK_REJECT)
      return { status: 200, body: reply(JSON.stringify({ supported, relevant: true, reason: supported ? 'Matches the source' : 'Not in the source' })) }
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
    const { status, body, delayMs } = answer(request)
    if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs))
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
