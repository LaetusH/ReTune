import { config } from '@vue/test-utils'
import { defineComponent } from 'vue'

/**
 * Components are mounted without `<UApp>`, so there is no tooltip provider: render tooltips as their
 * trigger only (the trigger keeps its `aria-label`, which tests can check).
 */
config.global.stubs.UTooltip = defineComponent({
  name: 'UTooltipStub',
  setup: (_, { slots }) => () => slots.default?.(),
})

/** Popovers render their trigger and their content inline (no portal, always open), so menus can be clicked. */
config.global.stubs.UPopover = defineComponent({
  name: 'UPopoverStub',
  setup: (_, { slots }) => () => [slots.default?.(), slots.content?.({ close: () => {} })],
})
