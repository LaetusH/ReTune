/**
 * The join link for a course code as students should open it. Behind a proxy or
 * tunnel (cloudflared) it uses the public host and https from X-Forwarded-*.
 */
export function useJoinLink(code: MaybeRefOrGetter<string | null | undefined>) {
  const requestUrl = useRequestURL({ xForwardedHost: true, xForwardedProto: true })
  const url = computed(() => {
    const value = toValue(code)
    return value ? joinUrl(requestUrl.origin, value) : ''
  })
  return {
    url,
    /** Without the protocol, for reading off a screen. */
    display: computed(() => url.value.replace(/^https?:\/\//, '')),
    /** The link only works on this machine (localhost), not on students' phones. */
    localOnly: computed(() => isLocalOnlyHost(requestUrl.hostname)),
  }
}
