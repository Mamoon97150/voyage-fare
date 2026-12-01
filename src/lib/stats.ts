// Anonymous numbers (1 Dec): how many visits, and how far they go. Sent to PostHog (Europe) by a
// plain request, without its library: an event's name, a kind of page, and a random number kept in
// memory only, forgotten when the page closes. No cookie, no account, no trip, nothing typed.
// Without VITE_POSTHOG_KEY (tests, GitHub, this computer), nothing is ever sent.

const URL = 'https://eu.i.posthog.com/i/v0/e/'
const OFF = 'vf-no-stats'

/** What can be counted, and the only details that may go with it. */
type Events = {
  page: { page: PageKind }
  account_created: undefined
  trip_created: { from: 'blank' | 'ai' | 'copy' }
  place_added: undefined
  option_added: undefined
  option_chosen: undefined
  marked_paid: { how: 'whole' | 'part' }
  invite_created: undefined
  invite_accepted: undefined
  share_link_made: undefined
  feedback_sent: { kind: 'broken' | 'unclear' | 'idea' | 'love' }
}

const PAGES = [
  [/^\/$/, 'Welcome'],
  [/^\/demo(\/|$)/, 'Demo'],
  [/^\/s\//, 'Shared trip'],
  [/^\/join\//, 'Invitation'],
  [/^\/sign-up/, 'Sign up'],
  [/^\/sign-in/, 'Sign in'],
  [/^\/privacy/, 'Privacy'],
  [/^\/trips\/?$/, 'Your trips'],
  [/^\/trips\/(new|import)/, 'New trip'],
  [/^\/trips\/[^/]+\/compare/, 'Compare'],
  [/^\/trips\/[^/]+\/budget/, 'Budget'],
  [/^\/trips\/[^/]+\/who-paid/, 'Who paid'],
  [/^\/trips\/[^/]+\/route/, 'Route'],
  [/^\/trips\/[^/]+\/settings/, 'Trip settings'],
  [/^\/trips\/[^/]+\/(import|booking-email)/, 'Bring in'],
  [/^\/trips\/[^/]+\/?$/, 'Trip'],
  [/^\/someday/, 'Someday'],
  [/^\/(me|account)/, 'Me'],
] as const
export type PageKind = (typeof PAGES)[number][1] | 'Other'

/** The kind of page, never its address: an address can hold a trip or a secret link. */
export const pageKind = (pathname: string): PageKind => PAGES.find(([re]) => re.test(pathname))?.[1] ?? 'Other'

const key = () => import.meta.env.VITE_POSTHOG_KEY as string | undefined
/** Is it plugged in at all? (The Privacy page only speaks of it then.) */
export const statsReady = () => Boolean(key())

/** Said no here, or in the browser ("Do Not Track", Global Privacy Control). */
export function statsWanted(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  if (nav.doNotTrack === '1' || nav.globalPrivacyControl) return false
  return statsChoice()
}

export function statsChoice(): boolean {
  try {
    return localStorage.getItem(OFF) === null
  } catch {
    return true
  }
}

/** Returns whether the choice could be kept (not in some private windows). */
export function setStatsChoice(on: boolean): boolean {
  try {
    if (on) localStorage.removeItem(OFF)
    else localStorage.setItem(OFF, '1')
    return true
  } catch {
    return false
  }
}

let visit: string | undefined

/** Count one thing. Never waits, never fails out loud: a lost number doesn't matter. */
export function count<E extends keyof Events>(event: E, ...[details]: Events[E] extends undefined ? [] : [Events[E]]) {
  try {
    const api_key = key()
    if (!api_key || !statsWanted()) return
    visit ??= crypto.randomUUID()
    void fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      body: JSON.stringify({
        api_key,
        event,
        distinct_id: visit,
        properties: { ...(details as object | undefined), $process_person_profile: false, $geoip_disable: true },
      }),
    }).catch(() => {})
  } catch {
    // Counting never gets in the way.
  }
}
