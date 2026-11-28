import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import IndexPage from '~/pages/index.vue'

describe('nuxt project', () => {
  it('renders the greeting page with English text', async () => {
    const wrapper = await mountSuspended(IndexPage)
    expect(wrapper.text()).toContain('ReTune')
  })
})
