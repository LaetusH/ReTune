import type { z } from 'zod'

/** Any failure of an AI request (not configured, network, timeout, HTTP error, unusable reply). */
export class AiError extends Error {
  override name = 'AiError'
}

export function aiEnabled() {
  return Boolean(serverConfig().openRouterApiKey)
}

export interface JsonCompletionRequest<S extends z.ZodType> {
  /** Name of the reply schema (letters, digits, `_`). */
  name: string
  system: string
  user: string
  /** Sent as a strict `json_schema` response format. Keep it simple: no length constraints. */
  jsonSchema: Record<string, unknown>
  /** Validates (and may normalise) the parsed reply. */
  schema: S
  maxTokens?: number
  timeoutMs?: number
}

/**
 * One chat completion via OpenRouter (OpenAI-compatible API) that must answer with JSON.
 * Throws `AiError` on any failure, so callers can fall back.
 */
export async function completeJson<S extends z.ZodType>(request: JsonCompletionRequest<S>): Promise<z.output<S>> {
  const { openRouterApiKey, openRouterModel, openRouterBaseUrl } = serverConfig()
  if (!openRouterApiKey) throw new AiError('OpenRouter is not configured')

  let res: Response
  try {
    res = await fetch(`${openRouterBaseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${openRouterApiKey}`,
        'content-type': 'application/json',
        'x-title': 'ReTune',
      },
      body: JSON.stringify({
        model: openRouterModel,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        temperature: 0,
        max_tokens: request.maxTokens ?? 500,
        response_format: {
          type: 'json_schema',
          json_schema: { name: request.name, strict: true, schema: request.jsonSchema },
        },
      }),
      signal: AbortSignal.timeout(request.timeoutMs ?? 20_000),
    })
  }
  catch (error) {
    throw new AiError(`OpenRouter request failed: ${(error as Error).message}`)
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new AiError(`OpenRouter responded ${res.status}: ${detail.slice(0, 200)}`)
  }
  return parseJsonReply(await res.json().catch(() => null), request.schema)
}

/** Extracts and validates the JSON content of a chat completion response body. */
export function parseJsonReply<S extends z.ZodType>(body: unknown, schema: S): z.output<S> {
  const choice = (body as { choices?: Array<{ message?: { content?: unknown }, finish_reason?: unknown }> } | null)?.choices?.[0]
  // Reasoning models spend hidden tokens from the same `max_tokens` budget; a cut-off reply is not JSON.
  if (choice?.finish_reason === 'length') throw new AiError('OpenRouter reply was cut off (max_tokens too low)')
  const content = choice?.message?.content
  if (typeof content !== 'string') throw new AiError('OpenRouter reply has no content')
  // Some models wrap JSON in a Markdown code fence despite the response format.
  const text = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  }
  catch {
    throw new AiError('OpenRouter reply is not JSON')
  }
  const result = schema.safeParse(parsed)
  if (!result.success) throw new AiError(`OpenRouter reply does not match the schema: ${result.error.message}`)
  return result.data
}
