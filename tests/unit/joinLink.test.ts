import { describe, expect, it } from 'vitest'
import { isLocalOnlyHost, joinCodeFromPath, joinUrl } from '../../shared/utils/joinLink'

describe('joinUrl', () => {
  it('appends /join/<code> to the origin', () => {
    expect(joinUrl('https://retune.example', 'AB3X7K')).toBe('https://retune.example/join/AB3X7K')
    expect(joinUrl('http://192.168.0.5:3000/', 'AB3X7K')).toBe('http://192.168.0.5:3000/join/AB3X7K')
  })
})

describe('isLocalOnlyHost', () => {
  it.each(['localhost', 'LOCALHOST', 'app.localhost', '127.0.0.1', '127.1.2.3', '::1', '[::1]', '0.0.0.0'])('%s is local only', (host) => {
    expect(isLocalOnlyHost(host)).toBe(true)
  })

  it.each(['192.168.0.5', '10.0.0.2', 'abc.trycloudflare.com', 'retune.example', 'localhost.example.com', '127.example.com'])('%s is reachable from other devices', (host) => {
    expect(isLocalOnlyHost(host)).toBe(false)
  })
})

describe('joinCodeFromPath', () => {
  it('extracts the code from a join path', () => {
    expect(joinCodeFromPath('/join/AB3X7K')).toBe('AB3X7K')
    expect(joinCodeFromPath('/join/AB3X7K/')).toBe('AB3X7K')
  })

  it('ignores other paths', () => {
    for (const path of [undefined, null, '', '/dashboard', '/join/', '/join/AB3X7K/extra', '/courses/join/AB3X7K']) {
      expect(joinCodeFromPath(path)).toBeNull()
    }
  })
})
