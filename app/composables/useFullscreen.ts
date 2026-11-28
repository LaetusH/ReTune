/**
 * Thin wrapper around the Fullscreen API. `enter()` must be called from a user
 * gesture (click/key), never on mount.
 */
export function useFullscreen(target?: MaybeRefOrGetter<HTMLElement | null | undefined>) {
  const isFullscreen = ref(false)
  const supported = ref(false)

  function update() {
    isFullscreen.value = !!document.fullscreenElement
  }

  async function enter() {
    const el = toValue(target) ?? document.documentElement
    try {
      await el.requestFullscreen()
    }
    catch {
      // Denied (no gesture / not allowed): stay windowed.
    }
  }

  async function exit() {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
  }

  function toggle() {
    return isFullscreen.value ? exit() : enter()
  }

  onMounted(() => {
    supported.value = !!document.documentElement.requestFullscreen
    update()
    document.addEventListener('fullscreenchange', update)
  })
  onBeforeUnmount(() => document.removeEventListener('fullscreenchange', update))

  return { isFullscreen: readonly(isFullscreen), supported: readonly(supported), enter, exit, toggle }
}
