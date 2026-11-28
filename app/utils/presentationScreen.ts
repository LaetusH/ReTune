const SCREEN_WINDOW = 'retune-screen'

export function screenUrl(lectureId: string) {
  return `/lectures/${lectureId}/screen`
}

/** Opens (or focuses) the presentation window. Must run inside a user gesture. */
export function openPresentationScreen(lectureId: string) {
  return window.open(screenUrl(lectureId), SCREEN_WINDOW, 'popup')
}

/**
 * Reserves the presentation window synchronously inside the click handler, so the
 * popup blocker allows it, and points it at the lecture once the id is known.
 */
export function reservePresentationScreen() {
  const win = window.open('', SCREEN_WINDOW, 'popup')
  return {
    navigate(lectureId: string) {
      if (win && !win.closed) win.location.href = screenUrl(lectureId)
    },
    cancel() {
      win?.close()
    },
  }
}
