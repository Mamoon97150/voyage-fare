import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { count, isRobot, pageKind, setStatsChoice, statsReady } from './stats'

const sent = vi.fn(() => Promise.resolve(new Response()))
const body = (n = 0) => JSON.parse((sent.mock.calls as unknown as [string, RequestInit][])[n][1].body as string)

beforeEach(() => {
  sent.mockClear()
  localStorage.clear()
  vi.stubGlobal('fetch', sent)
  vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('anonymous numbers', () => {
  it('without the key, nothing is sent', () => {
    vi.stubEnv('VITE_POSTHOG_KEY', '')
    count('place_added')
    expect(statsReady()).toBe(false)
    expect(sent).not.toHaveBeenCalled()
  })

  it('an event: its name, a random number for the visit, no profile, no place', () => {
    count('trip_created', { from: 'ai' })
    count('place_added')
    expect(body()).toEqual({
      api_key: 'phc_test',
      event: 'trip_created',
      distinct_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      properties: { from: 'ai', $process_person_profile: false, $geoip_disable: true },
    })
    expect(body(1).distinct_id).toBe(body().distinct_id) // the same visit
    const [url, init] = (sent.mock.calls as unknown as [string, RequestInit][])[0]
    expect(url).toBe('https://eu.i.posthog.com/i/v0/e/')
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
    expect(Object.keys(localStorage)).toEqual([]) // nothing kept on the device
  })

  it('said no, here or in the browser: nothing is sent', () => {
    setStatsChoice(false)
    count('place_added')
    setStatsChoice(true)
    vi.stubGlobal('navigator', { doNotTrack: '1' })
    count('place_added')
    vi.stubGlobal('navigator', { globalPrivacyControl: true })
    count('place_added')
    expect(sent).not.toHaveBeenCalled()
  })

  it.each([
    ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', true],
    ['Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/130.0 Safari/537.36', true],
    ['facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', true],
    ['WhatsApp/2.23.20.0', true],
    ['vercel-screenshot/1.0', true],
    ['curl/8.5.0', true],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
      false,
    ],
    ['Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0', false],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36', false],
    ['Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36', false],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Instagram 350.0 (iPhone15,2)', false],
  ])('%s: robot %s', (userAgent, robot) => {
    vi.stubGlobal('navigator', { userAgent })
    count('place_added')
    expect(isRobot()).toBe(robot)
    expect(sent).toHaveBeenCalledTimes(robot ? 0 : 1)
  })

  it('a browser driven by a program isn’t counted', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 Chrome/130.0', webdriver: true })
    count('place_added')
    expect(sent).not.toHaveBeenCalled()
  })

  it('a failure never shows', async () => {
    sent.mockRejectedValueOnce(new Error('offline'))
    expect(() => count('place_added')).not.toThrow()
    await Promise.resolve()
    vi.stubGlobal('fetch', () => {
      throw new Error('blocked')
    })
    expect(() => count('place_added')).not.toThrow()
  })

  it.each([
    ['/', 'Welcome'],
    ['/demo/compare', 'Demo'],
    ['/s/secret-token/budget', 'Shared trip'],
    ['/join/secret-token', 'Invitation'],
    ['/trips', 'Your trips'],
    ['/trips/new', 'New trip'],
    ['/trips/abc', 'Trip'],
    ['/trips/abc/who-paid', 'Who paid'],
    ['/trips/abc/booking-email', 'Bring in'],
    ['/trips/abc/unknown', 'Other'],
    ['/admin/people', 'Other'],
  ])('%s is only “%s”', (path, kind) => expect(pageKind(path)).toBe(kind))
})
