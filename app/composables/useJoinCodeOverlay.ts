type OverlayMessage
  = | { type: 'state', visible: boolean }
    | { type: 'request' }

/**
 * Whether the presentation window shows the join code to the room. The presenter
 * owns the state; the screen window follows it. Both run in the lecturer's
 * browser, so a BroadcastChannel is enough and the code never leaves it.
 */
export function useJoinCodeOverlay(lectureId: MaybeRefOrGetter<string>, role: 'presenter' | 'screen') {
  const visible = ref(false)
  let channel: BroadcastChannel | null = null

  function post(message: OverlayMessage) {
    channel?.postMessage(message)
  }

  onMounted(() => {
    if (typeof BroadcastChannel === 'undefined') return
    channel = new BroadcastChannel(`retune:lecture:${toValue(lectureId)}:join-code`)
    channel.onmessage = (event: MessageEvent<OverlayMessage>) => {
      const message = event.data
      if (message.type === 'state' && role === 'screen') visible.value = message.visible
      if (message.type === 'request' && role === 'presenter') post({ type: 'state', visible: visible.value })
    }
    // A screen that (re)opens asks the presenter for the current state.
    if (role === 'screen') post({ type: 'request' })
  })

  onBeforeUnmount(() => {
    channel?.close()
    channel = null
  })

  function set(value: boolean) {
    visible.value = value
    post({ type: 'state', visible: value })
  }

  return {
    visible: readonly(visible),
    set,
    toggle: () => set(!visible.value),
  }
}
