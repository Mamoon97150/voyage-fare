// Each airport's time zone, so a flight's duration is the real one (1 Dec). The list (7,900 airports)
// is its own file, loaded the first time Compare shows a journey.
import { useSyncExternalStore } from 'react'

export type Airport = { zone: string; lat: number; lon: number }
export type Airports = ReadonlyMap<string, Airport>

export function readAirports(text: string): Airports {
  const map = new Map<string, Airport>()
  for (const line of text.trim().split('\n')) {
    const [zone, ...list] = line.split(' ')
    for (const one of list) {
      const [lat, lon] = one.slice(3).split(',').map(Number)
      map.set(one.slice(0, 3), { zone, lat, lon })
    }
  }
  return map
}

let loaded: Airports | null = null
let loading = false
const waiting = new Set<() => void>()

function subscribe(tell: () => void) {
  waiting.add(tell)
  if (!loaded && !loading) {
    loading = true
    import('./airportData')
      .then((m) => {
        loaded = readAirports(m.AIRPORT_DATA)
        waiting.forEach((w) => w())
      })
      // No signal: durations stay approximate ("≈"), the next visit tries again.
      .catch(() => {})
      .finally(() => (loading = false))
  }
  return () => {
    waiting.delete(tell)
  }
}

const idle = () => () => {}

/** The airports, or null until they're there. */
export const useAirports = (wanted: boolean) => useSyncExternalStore(wanted ? subscribe : idle, () => loaded)

/** Minutes ahead of UTC in a zone at a moment. Null when the browser doesn't know the zone. */
export function offsetAt(zone: string, at: number): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    }).formatToParts(at)
    const n = (type: string) => Number(parts.find((p) => p.type === type)?.value)
    const local = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'))
    return Math.round((local - at) / 60000)
  } catch {
    return null
  }
}

/** Kilometres between two airports, as the crow flies. */
export function kmBetween(a: Airport, b: Airport): number {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)))
}
