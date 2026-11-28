/** Only allow same-site absolute paths as post-login redirect targets. */
export function safeRedirect(value: unknown): string | undefined {
  const target = Array.isArray(value) ? value[0] : value
  if (typeof target !== 'string') return undefined
  if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) return undefined
  if (target === '/') return undefined
  return target
}
