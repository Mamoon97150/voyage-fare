import { noteFresh } from './asOf'

// The trips already opened, kept while the app is open: going from Trip to Compare shows the notebook
// straight away, and it's read again behind (29 Nov). Emptied when the account changes.
const kept = new Map<string, unknown>()
const MAX = 12
// What was read for an account that left is never kept; an older reading never replaces a newer one.
let era = 0
let turn = 0
const newest = new Map<string, number>()

export const recall = <T>(key: string): T | undefined => kept.get(key) as T | undefined

export function keep(key: string, value: unknown) {
  kept.delete(key)
  kept.set(key, value)
  if (kept.size > MAX) kept.delete(kept.keys().next().value as string)
}

/**
 * Call before reading; what it returns keeps the answer. Also when the page was left meanwhile: the
 * next one opens with it instead of "Opening your notebook…".
 */
function reading(key: string) {
  const mine = ++turn
  const then = era
  newest.set(key, mine)
  return (value: unknown) => {
    if (then === era && newest.get(key) === mine) keep(key, value)
  }
}

// The same reading asked twice at once (the page and the menu around it): one is enough. Only while
// it's on its way and just begun, so a change made meanwhile is never missed.
const JUST_BEGUN = 1500
const onTheWay = new Map<string, { since: number; answer: Promise<unknown> }>()

export function readOnce<T>(key: string, read: () => Promise<T>): Promise<T> {
  const before = onTheWay.get(key)
  if (before && Date.now() - before.since < JUST_BEGUN) return before.answer as Promise<T>
  const answer = readFresh(key, read)
  const mine = { since: Date.now(), answer }
  onTheWay.set(key, mine)
  const done = () => {
    if (onTheWay.get(key) === mine) onTheWay.delete(key)
  }
  answer.then(done, done)
  return answer
}

/** After a change: read again, whatever is on its way. */
export function readFresh<T>(key: string, read: () => Promise<T>): Promise<T> {
  onTheWay.delete(key)
  const keepIt = reading(key)
  const since = Date.now()
  const then = era
  return read().then((value) => {
    keepIt(value ?? undefined)
    if (value && then === era && (key === TRIPS || key.startsWith('trip::'))) noteFresh(key, since)
    return value
  })
}

export const forget = (key: string) => {
  onTheWay.delete(key)
  newest.delete(key)
  kept.delete(key)
}

export function forgetTrips() {
  era++
  onTheWay.clear()
  newest.clear()
  kept.clear()
}

export const tripKey = (base: string | undefined, tripId: string) => `trip:${base ?? ''}:${tripId}`
export const TRIPS = 'trips'
