import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import JoinQrCode from '~/components/course/JoinQrCode.vue'

function svgOf(src: string) {
  return decodeURIComponent(src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''))
}

describe('JoinQrCode', () => {
  it('renders the link as an SVG QR code with alt text', async () => {
    const wrapper = await mountSuspended(JoinQrCode, { props: { url: 'https://retune.example/join/AB3X7K' } })
    await flushPromises()
    const img = wrapper.find('img')
    expect(img.attributes('alt')).toBe('QR code with the join link')
    expect(img.attributes('src')).toMatch(/^data:image\/svg\+xml/)
    expect(svgOf(img.attributes('src')!)).toMatch(/^<svg[\s\S]*<path/)
  })

  it('re-renders when the link changes', async () => {
    const wrapper = await mountSuspended(JoinQrCode, { props: { url: 'https://retune.example/join/AB3X7K' } })
    await flushPromises()
    const before = wrapper.find('img').attributes('src')
    await wrapper.setProps({ url: 'https://retune.example/join/ZZ9ZZ9' })
    await flushPromises()
    expect(wrapper.find('img').attributes('src')).not.toBe(before)
  })
})
