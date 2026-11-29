// The trips already opened, kept while the app is open: going from Trip to Compare shows the notebook
// straight away, and it's read again behind (29 Nov). Emptied when the account changes.
const kept = new Map<string, unknown>()
const MAX = 6

export const recall = <T>(key: string): T | undefined => kept.get(key) as T | undefined

export function keep(key: string, value: unknown) {
  kept.delete(key)
  kept.set(key, value)
  if (kept.size > MAX) kept.delete(kept.keys().next().value as string)
}

export const forgetTrips = () => kept.clear()
