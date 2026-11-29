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
export function reading(key: string) {
  const mine = ++turn
  const then = era
  newest.set(key, mine)
  return (value: unknown) => {
    if (then === era && newest.get(key) === mine) keep(key, value)
  }
}

export const forget = (key: string) => {
  newest.delete(key)
  kept.delete(key)
}

export function forgetTrips() {
  era++
  newest.clear()
  kept.clear()
}

export const tripKey = (base: string | undefined, tripId: string) => `trip:${base ?? ''}:${tripId}`
export const TRIPS = 'trips'
