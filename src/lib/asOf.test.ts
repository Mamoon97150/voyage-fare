import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The module listens to the service worker as it loads: a fresh copy each time, with a stand-in.
let say: (data: unknown) => void = () => {}
async function fresh() {
  vi.resetModules()
  vi.stubGlobal('navigator', {
    onLine: true,
    language: 'en',
    serviceWorker: {
      addEventListener: (_: string, f: (e: { data: unknown }) => void) => (say = (data) => f({ data })),
    },
  })
  return import('./asOf')
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 1, 14, 32))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('as of when', () => {
  it('a reading from the internet is dated; nothing known otherwise', async () => {
    const { asOf, noteFresh } = await fresh()
    expect(asOf('trips')).toBeNull()
    noteFresh('trips', Date.now())
    expect(asOf('trips')).toBe(Date.now())
  })

  it('what the phone kept isn’t news: offline, or the worker says so', async () => {
    const { asOf, noteFresh } = await fresh()
    noteFresh('trip::t1', Date.now())
    const then = Date.now()
    vi.setSystemTime(new Date(2026, 11, 1, 15, 0))
    const since = Date.now()
    vi.setSystemTime(new Date(2026, 11, 1, 15, 0, 2))
    say({ type: 'from-kept' })
    noteFresh('trip::t1', since)
    expect(asOf('trip::t1')).toBe(then)
    vi.setSystemTime(new Date(2026, 11, 1, 16, 0))
    ;(navigator as { onLine: boolean }).onLine = false
    noteFresh('trip::t1', Date.now())
    expect(asOf('trip::t1')).toBe(then)
    ;(navigator as { onLine: boolean }).onLine = true
    noteFresh('trip::t1', Date.now())
    expect(asOf('trip::t1')).toBe(Date.now())
  })

  it('thirty at most, the latest; forgotten when asked; a broken note is no note', async () => {
    const { asOf, forgetAsOf, noteFresh } = await fresh()
    for (let i = 0; i < 35; i++) {
      vi.advanceTimersByTime(1000)
      noteFresh(`trip::${i}`, Date.now())
    }
    expect(asOf('trip::0')).toBeNull()
    expect(asOf('trip::34')).toBe(Date.now())
    forgetAsOf()
    expect(asOf('trip::34')).toBeNull()
    localStorage.setItem('vf-as-of', '{oops')
    expect(asOf('trip::34')).toBeNull()
    localStorage.setItem('vf-as-of', 'null')
    expect(asOf('trip::34')).toBeNull()
  })

  it('the time today, the date too another day', async () => {
    const { timeWords } = await fresh()
    expect(timeWords(Date.now())).toBe('14:32')
    expect(timeWords(new Date(2026, 10, 29, 9, 5).getTime())).toMatch(/29.*Nov.*09:05|Nov.*29.*09:05/)
  })
})
