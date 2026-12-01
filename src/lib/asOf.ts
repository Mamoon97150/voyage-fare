// "As of 14:32" in the Offline strip (1 Dec): when each trip, and Your trips, last came from the
// internet. Kept on the phone (times only), forgotten when the account changes or on "Keep my trips" off.
import { locale } from './i18n'

const KEY = 'vf-as-of'
const MAX = 30

// The service worker says when it answers with what it kept (pwa/sw.js): that isn't news.
let lastKept = 0
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener?.('message', (e: MessageEvent) => {
    if (e.data?.type === 'from-kept') lastKept = Date.now()
  })
}

function all(): Record<string, number> {
  try {
    const read: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return read && typeof read === 'object' ? (read as Record<string, number>) : {}
  } catch {
    return {}
  }
}

/** A reading that began at `since` has come: from the internet, unless the phone answered. */
export function noteFresh(key: string, since: number) {
  if (!navigator.onLine || lastKept >= since) return
  try {
    const times = Object.entries({ ...all(), [key]: Date.now() }).sort((a, b) => b[1] - a[1])
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(times.slice(0, MAX))))
  } catch {
    // Private window: the strip just doesn't say the time.
  }
}

export function asOf(key: string): number | null {
  const at = all()[key]
  return typeof at === 'number' ? at : null
}

export function forgetAsOf() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
  }
}

/** "14:32" today, "29 Nov, 14:32" another day. */
export function timeWords(at: number, now = Date.now()): string {
  const d = new Date(at)
  const time = new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
  if (d.toDateString() === new Date(now).toDateString()) return time
  return `${new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }).format(d)}, ${time}`
}
