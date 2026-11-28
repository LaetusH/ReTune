import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CourseCard from '~/components/course/CourseCard.vue'

const course = { id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', title: 'Compilers', ownerName: 'Grace', liveLecture: null }

describe('CourseCard', () => {
  it('shows title and owner, no live badge when not live', async () => {
    const wrapper = await mountSuspended(CourseCard, { props: { course } })
    expect(wrapper.text()).toContain('Compilers')
    expect(wrapper.text()).toContain('by Grace')
    expect(wrapper.find('[data-testid="live-badge"]').exists()).toBe(false)
  })

  it('shows the live badge and the join button for students', async () => {
    const wrapper = await mountSuspended(CourseCard, {
      props: { course: { ...course, liveLecture: '01ARZ3NDEKTSV4RRFFQ69G5FAW' }, showJoinLive: true },
    })
    expect(wrapper.find('[data-testid="live-badge"]').text()).toContain('Live')
    const link = wrapper.find('a[href="/lectures/01ARZ3NDEKTSV4RRFFQ69G5FAW"]')
    expect(link.text()).toContain('Join live lecture')
  })

  it('shows the join code to the owner', async () => {
    const wrapper = await mountSuspended(CourseCard, { props: { course: { ...course, joinCode: 'ABC234' } } })
    expect(wrapper.text()).toContain('ABC234')
  })
})
