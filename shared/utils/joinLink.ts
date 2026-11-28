/** The link a student opens (or scans) to join a course: `/join/<code>` on the app's origin. */
export function joinUrl(origin: string, code: string) {
  return `${origin.replace(/\/+$/, '')}/join/${encodeURIComponent(code)}`
}

/**
 * Whether a hostname only resolves on the lecturer's own machine, so a QR code or
 * link with it cannot work on students' phones. LAN addresses (192.168.x.x etc.)
 * and public hosts are fine.
 */
export function isLocalOnlyHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return host === 'localhost'
    || host.endsWith('.localhost')
    || host === '::1'
    || host === '0.0.0.0'
    || /^127(?:\.\d{1,3}){3}$/.test(host)
}

/** The join code in a `/join/<code>` path (e.g. a post-login redirect), otherwise null. */
export function joinCodeFromPath(path: string | null | undefined) {
  const match = path?.match(/^\/join\/([^/?#]+)\/?$/)
  return match ? decodeURIComponent(match[1]!) : null
}
