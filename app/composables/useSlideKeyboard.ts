export interface SlideKeyHandlers {
  next: () => void
  prev: () => void
  first?: () => void
  last?: () => void
}

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', ' ', 'PageDown'])
const PREV_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp'])

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el?.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/**
 * Presenter keys: → ↓ Space PageDown = next, ← ↑ PageUp = prev, Home/End.
 * Presentation clickers send PageUp/PageDown. Registered on `window` while the
 * calling component is mounted; ignored while typing or with modifier keys.
 */
export function useSlideKeyboard(handlers: SlideKeyHandlers, enabled: MaybeRefOrGetter<boolean> = true) {
  function onKeydown(event: KeyboardEvent) {
    if (!toValue(enabled) || event.defaultPrevented) return
    if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return
    let handler: (() => void) | undefined
    if (NEXT_KEYS.has(event.key)) handler = handlers.next
    else if (PREV_KEYS.has(event.key)) handler = handlers.prev
    else if (event.key === 'Home') handler = handlers.first
    else if (event.key === 'End') handler = handlers.last
    if (!handler) return
    event.preventDefault()
    handler()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
