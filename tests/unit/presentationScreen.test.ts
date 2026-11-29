import { describe, expect, it } from 'vitest'
import { otherScreen, screenFeatures } from '../../app/utils/presentationScreen'

const laptop = { left: 0, top: 0, width: 1512, height: 982, availLeft: 0, availTop: 25, availWidth: 1512, availHeight: 957, isPrimary: true }
const projector = { left: 1512, top: 0, width: 1920, height: 1080, availLeft: 1512, availTop: 0, availWidth: 1920, availHeight: 1080, isPrimary: false }
const monitor = { left: -2560, top: 0, width: 2560, height: 1440, availLeft: -2560, availTop: 0, availWidth: 2560, availHeight: 1440, isPrimary: false }

describe('presentation screen placement', () => {
  it('picks a screen other than the one the presenter is on', () => {
    expect(otherScreen({ screens: [laptop, projector], currentScreen: laptop })).toBe(projector)
    // The presenter window was moved to the external screen: the laptop is the other one.
    expect(otherScreen({ screens: [laptop, projector], currentScreen: { ...projector } })).toBe(laptop)
  })

  it('prefers a non-primary screen and has none with a single screen', () => {
    expect(otherScreen({ screens: [{ ...laptop, isPrimary: false }, projector, { ...monitor, isPrimary: true }], currentScreen: projector })).toEqual({ ...laptop, isPrimary: false })
    expect(otherScreen({ screens: [laptop], currentScreen: laptop })).toBeNull()
  })

  it('fills the target screen and asks for fullscreen', () => {
    expect(screenFeatures(projector)).toBe('popup,left=1512,top=0,width=1920,height=1080,fullscreen')
    expect(screenFeatures(monitor)).toBe('popup,left=-2560,top=0,width=2560,height=1440,fullscreen')
    expect(screenFeatures(null)).toBe('popup')
  })
})
