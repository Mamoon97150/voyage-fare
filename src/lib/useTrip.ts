import { useCallback, useEffect, useState } from 'react'
import { explainAuthError } from './authForm'
import { loadTrip, useDemo } from './demo'
import { reading, recall, tripKey } from './tripCache'
import type { TripDetail } from './trips'

/**
 * Load a whole trip for a page, and reload it after a change (code review, 14 Nov: it was
 * written out on each page). detail: undefined while loading, null when the trip isn't there.
 * A trip opened a moment ago shows at once, and is read again behind.
 */
export function useTrip(tripId: string) {
  const demo = useDemo()
  const key = tripKey(demo?.base, tripId)
  const [state, setState] = useState<{ key: string; detail: TripDetail | null | undefined }>(() => ({
    key,
    detail: recall<TripDetail>(key),
  }))
  const [loadError, setLoadError] = useState<string>()

  const got = useCallback((detail: TripDetail | null) => setState({ key, detail }), [key])

  const load = useCallback(() => {
    const keepIt = reading(key)
    return loadTrip(demo, tripId)
      .then((d) => {
        keepIt(d ?? undefined)
        got(d)
      })
      .catch((e) => setLoadError(explainAuthError(e).message))
  }, [demo, tripId, key, got])

  useEffect(() => {
    let active = true
    const keepIt = reading(key)
    loadTrip(demo, tripId)
      .then((d) => {
        keepIt(d ?? undefined)
        if (active) got(d)
      })
      // No signal, but the trip was just on screen: it stays.
      .catch((e) => active && !recall(key) && setLoadError(explainAuthError(e).message))
    return () => {
      active = false
    }
  }, [demo, tripId, key, got])

  // Another trip in the same page: never the previous one's lines.
  return { detail: state.key === key ? state.detail : recall<TripDetail>(key), loadError, load }
}
