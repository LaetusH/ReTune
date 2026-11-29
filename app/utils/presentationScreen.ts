const SCREEN_WINDOW = 'retune-screen'

export function screenUrl(lectureId: string) {
  return `/lectures/${lectureId}/screen`
}

/* ---------- Second screen (Window Management API, Chromium) ---------- */

/** The parts of a `ScreenDetailed` used here (not in TypeScript's DOM lib yet). */
interface ScreenArea {
  left: number
  top: number
  width: number
  height: number
  availLeft: number
  availTop: number
  availWidth: number
  availHeight: number
  isPrimary?: boolean
}

interface ScreenDetailsLike {
  screens: ScreenArea[]
  currentScreen: ScreenArea
}

/** The screen the presentation window goes to: not the one the presenter is on. */
let target: ScreenArea | null = null
/** The presentation window this page opened (or that reported back to it), for fullscreen delegation. */
let screenWindow: Window | null = null

function sameScreen(a: ScreenArea, b: ScreenArea) {
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height
}

/** Another screen than the current one, a non-primary one first (the projector). */
export function otherScreen(details: ScreenDetailsLike): ScreenArea | null {
  const others = details.screens.filter(screen => !sameScreen(screen, details.currentScreen))
  return others.find(screen => !screen.isPrimary) ?? others[0] ?? null
}

/** Window features that place a popup on `screen`, filling it (and fullscreen where Chrome supports that). */
export function screenFeatures(screen: ScreenArea | null) {
  if (!screen) return 'popup'
  return `popup,left=${screen.availLeft},top=${screen.availTop},width=${screen.availWidth},height=${screen.availHeight},fullscreen`
}

/**
 * Finds the other screen. `prompt`: may ask for the window-management permission (once per site);
 * otherwise only uses it when already granted. Null on one screen, without support or permission.
 */
async function loadTarget(prompt: boolean): Promise<ScreenArea | null> {
  const getScreenDetails = (window as Window & { getScreenDetails?: () => Promise<ScreenDetailsLike> }).getScreenDetails
  if (!getScreenDetails) return null
  if (!prompt) {
    try {
      const status = await navigator.permissions.query({ name: 'window-management' as PermissionName })
      if (status.state !== 'granted') return null
    }
    catch {
      return null
    }
  }
  try {
    target = otherScreen(await getScreenDetails.call(window))
  }
  catch {
    target = null
  }
  return target
}

/** Looks up the other screen ahead of time (no prompt), so the window can open there at once. */
export function primePresentationScreen() {
  if (import.meta.client) void loadTarget(false)
}

/** Moves an open window to the other screen (asks for permission the first time). */
function moveToOtherScreen(win: Window) {
  void loadTarget(true).then((screen) => {
    if (!screen || win.closed) return
    try {
      win.moveTo(screen.availLeft, screen.availTop)
      win.resizeTo(screen.availWidth, screen.availHeight)
    }
    catch {
      // Not allowed: the window stays where the browser put it.
    }
  })
}

/** Opens the window on the other screen if it is known, otherwise opens it and moves it there. */
function openScreenWindow(url: string) {
  const known = target
  const win = window.open(url, SCREEN_WINDOW, screenFeatures(known))
  if (win) {
    screenWindow = win
    if (!known) moveToOtherScreen(win)
  }
  return win
}

/** Opens (or focuses) the presentation window. Must run inside a user gesture. */
export function openPresentationScreen(lectureId: string) {
  return openScreenWindow(screenUrl(lectureId))
}

/**
 * Reserves the presentation window synchronously inside the click handler, so the
 * popup blocker allows it, and points it at the lecture once the id is known.
 */
export function reservePresentationScreen() {
  const win = openScreenWindow('')
  return {
    navigate(lectureId: string) {
      if (win && !win.closed) win.location.href = screenUrl(lectureId)
    },
    cancel() {
      win?.close()
    },
  }
}

/* ---------- Fullscreen from the presenter (capability delegation, Chrome 100+) ---------- */

export const SCREEN_FULLSCREEN_MESSAGE = 'retune:fullscreen'

/** Remembers the presentation window (it reported to this page, e.g. after a reload). */
export function setPresentationScreenWindow(win: Window | null) {
  screenWindow = win
}

/**
 * Lets the presentation window go fullscreen: hands this window's user activation (a click or key
 * press, must be in progress) to it. False when there is no window or the browser refuses.
 */
export function delegateScreenFullscreen() {
  if (!screenWindow || screenWindow.closed) return false
  try {
    screenWindow.postMessage({ type: SCREEN_FULLSCREEN_MESSAGE }, { targetOrigin: window.location.origin, delegate: 'fullscreen' } as WindowPostMessageOptions)
    return true
  }
  catch {
    // No user activation or no support for delegation.
    return false
  }
}
