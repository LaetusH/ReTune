/** State of the presentation window as the presenter sees it. */
export type ScreenState = 'closed' | 'windowed' | 'fullscreen'

interface ScreenReport {
  type: 'retune:screen'
  lectureId: string
  state: ScreenState
  /** The window just (re)loaded its page. */
  loaded?: boolean
}

function isReport(data: unknown, lectureId: string): data is ScreenReport {
  return !!data && typeof data === 'object' && (data as ScreenReport).type === 'retune:screen' && (data as ScreenReport).lectureId === lectureId
}

/** Keys that never start fullscreen (Escape leaves it; modifiers alone do nothing). */
const IGNORED_KEYS = new Set(['Escape', 'Shift', 'Control', 'Alt', 'Meta', 'Tab'])

/**
 * Presenter: knows whether the presentation window is open and fullscreen, and makes it go
 * fullscreen on the lecturer's first key press or click in the presenter after it opened
 * (a page cannot go fullscreen by itself, so the presenter hands over its user activation).
 *
 * The screen reports to its opener with `postMessage`, so the presenter also gets a reference to
 * the window after a reload; a BroadcastChannel asks an open screen to report again.
 */
export function usePresentationScreenPresenter(lectureId: MaybeRefOrGetter<string>) {
  const state = ref<ScreenState>('closed')
  /** Go fullscreen on the next key press or click (once per loaded screen page, or per presenter page). */
  let armed = false
  let reported = false
  let channel: BroadcastChannel | null = null

  function goFullscreen() {
    if (state.value !== 'windowed') return false
    const sent = delegateScreenFullscreen()
    if (sent) armed = false
    return sent
  }

  function onMessage(event: MessageEvent) {
    if (event.origin !== window.location.origin || !isReport(event.data, toValue(lectureId))) return
    state.value = event.data.state
    if (event.data.state === 'closed') {
      setPresentationScreenWindow(null)
      armed = false
      return
    }
    if (event.source) setPresentationScreenWindow(event.source as Window)
    // A screen that just opened, or the first report this page gets (it opened before this page loaded).
    if (event.data.loaded || !reported) armed = true
    reported = true
  }

  function onActivation(event: Event) {
    if (!armed || state.value !== 'windowed') return
    if (event instanceof KeyboardEvent && (IGNORED_KEYS.has(event.key) || event.repeat)) return
    goFullscreen()
  }

  onMounted(() => {
    window.addEventListener('message', onMessage)
    window.addEventListener('keydown', onActivation, true)
    window.addEventListener('pointerdown', onActivation, true)
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(`retune:lecture:${toValue(lectureId)}:screen`)
      channel.postMessage({ type: 'report' })
    }
  })
  onBeforeUnmount(() => {
    window.removeEventListener('message', onMessage)
    window.removeEventListener('keydown', onActivation, true)
    window.removeEventListener('pointerdown', onActivation, true)
    channel?.close()
    channel = null
  })

  return { state: readonly(state), goFullscreen }
}

/**
 * Screen: reports its state to the presenter (its opener) and goes fullscreen when the presenter
 * hands over a user activation (`delegateScreenFullscreen`).
 */
export function usePresentationScreenReporter(lectureId: MaybeRefOrGetter<string>, options: {
  isFullscreen: Ref<boolean> | Readonly<Ref<boolean>>
  enterFullscreen: () => void
}) {
  let channel: BroadcastChannel | null = null

  function report(state: ScreenState, loaded = false) {
    const message: ScreenReport = { type: 'retune:screen', lectureId: toValue(lectureId), state, loaded }
    try {
      window.opener?.postMessage(message, window.location.origin)
    }
    catch {
      // The presenter window is gone or elsewhere.
    }
  }
  const current = () => (options.isFullscreen.value ? 'fullscreen' : 'windowed')

  function onMessage(event: MessageEvent) {
    if (event.origin !== window.location.origin || event.data?.type !== SCREEN_FULLSCREEN_MESSAGE) return
    options.enterFullscreen()
  }
  const onPageHide = () => report('closed')

  watch(options.isFullscreen, () => report(current()))

  onMounted(() => {
    window.addEventListener('message', onMessage)
    window.addEventListener('pagehide', onPageHide)
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(`retune:lecture:${toValue(lectureId)}:screen`)
      channel.onmessage = (event: MessageEvent<{ type: string }>) => {
        if (event.data?.type === 'report') report(current())
      }
    }
    report(current(), true)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('message', onMessage)
    window.removeEventListener('pagehide', onPageHide)
    channel?.close()
    channel = null
  })
}
