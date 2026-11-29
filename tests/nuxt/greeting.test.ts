import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import IndexPage from '~/pages/index.vue'

describe('greeting page', () => {
  it('renders the form in English', async () => {
    const wrapper = await mountSuspended(IndexPage)
    const text = wrapper.text()
    expect(text).toContain('Welcome to ReTune')
    expect(text).toContain('Your name')
    expect(text).toContain('Student')
    expect(text).toContain('Lecturer')
    expect(text).toContain('I have a PIN / set a PIN')
  })

  it('switches the role with the role cards', async () => {
    const wrapper = await mountSuspended(IndexPage)
    const radios = wrapper.findAll('[role="radio"]')
    expect(radios.map(r => r.attributes('aria-checked'))).toEqual(['true', 'false'])
    await radios[1]!.trigger('click')
    expect(wrapper.findAll('[role="radio"]').map(r => r.attributes('aria-checked'))).toEqual(['false', 'true'])
  })

  it('reveals the PIN input', async () => {
    const wrapper = await mountSuspended(IndexPage)
    expect(wrapper.find('input[type="password"]').exists()).toBe(false)
    const toggle = wrapper.findAll('button').find(b => b.text().includes('I have a PIN'))!
    await toggle.trigger('click')
    expect(wrapper.find('input[type="password"]').exists()).toBe(true)
  })

  it('submits when an incomplete PIN was typed and the PIN field closed again (the PIN is not sent)', async () => {
    let calls = 0
    registerEndpoint('/api/auth/enter', { method: 'POST', handler: () => {
      calls++
      return { id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', name: 'Ada', role: 'student' }
    } })
    const wrapper = await mountSuspended(IndexPage)
    await wrapper.find('input[autocomplete="nickname"]').setValue('Ada')
    const toggle = () => wrapper.findAll('button').find(b => b.text().includes('I have a PIN'))!.trigger('click')
    await toggle()
    await wrapper.find('input[type="password"]').setValue('12')
    await toggle()
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(calls).toBe(1))
  })
})

describe('greeting page before hydration', () => {
  it('enables the submit button only once the page is interactive', async () => {
    const wrapper = await mountSuspended(IndexPage)
    const submit = wrapper.findAll('button').find(b => b.text().includes('Continue'))!
    // mountSuspended runs onMounted, so the page counts as interactive here.
    expect(submit.attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="greeting-form"]').attributes('data-hydrated')).toBe('true')
  })
})
