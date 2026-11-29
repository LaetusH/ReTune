import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import SlidePicker from '~/components/feedback/SlidePicker.vue'

async function mount(currentSlide: number, modelValue: number | null = null) {
  const wrapper = await mountSuspended(SlidePicker, {
    props: {
      currentSlide,
      modelValue,
      'onUpdate:modelValue': (value: number | null) => wrapper.setProps({ modelValue: value }),
    },
  })
  return wrapper
}

const value = (w: Awaited<ReturnType<typeof mount>>) => w.find('[data-testid="slide-picker-value"]').text()
const button = (w: Awaited<ReturnType<typeof mount>>, name: string) => w.find(`[data-testid="slide-picker-${name}"]`)

describe('FeedbackSlidePicker', () => {
  it('starts on the current slide and hides the arrows that lead nowhere, keeping their space', async () => {
    const wrapper = await mount(2)
    expect(value(wrapper)).toBe('Current slide (3)')
    expect(button(wrapper, 'later').classes()).toContain('invisible')
    expect(button(wrapper, 'earlier').classes()).not.toContain('invisible')
    expect(button(wrapper, 'reset').exists()).toBe(false)

    await button(wrapper, 'earlier').trigger('click')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([1])
    expect(value(wrapper)).toBe('Slide 2')
    await button(wrapper, 'earlier').trigger('click')
    expect(value(wrapper)).toBe('Slide 1')
    expect(button(wrapper, 'earlier').classes()).toContain('invisible')
    expect(button(wrapper, 'later').classes()).not.toContain('invisible')

    // Stepping forward up to the current slide means "current" again (null).
    await button(wrapper, 'later').trigger('click')
    await button(wrapper, 'later').trigger('click')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([null])
    expect(value(wrapper)).toBe('Current slide (3)')
  })

  it('goes back to the current slide via the reset link', async () => {
    const wrapper = await mount(4, 1)
    expect(value(wrapper)).toBe('Slide 2')
    await button(wrapper, 'reset').trigger('click')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([null])
  })

  it('follows the current slide when the presenter goes back past the chosen one', async () => {
    const wrapper = await mount(5, 3)
    await wrapper.setProps({ currentSlide: 3 })
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([null])
  })
})
