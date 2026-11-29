// The public demo trip (build 7, step 3, mockup demo-v5): a read-only trip based on a real one, opened
// from the welcome page without signing up. The trip itself says it's the demo (trips.is_demo).
import { createContext, useContext } from 'react'
import { useParams } from 'react-router'
import { getTrip, sharedTrip, type Trip, type TripDetail } from './trips'
import { viewerOf } from './tripView'
import { currentLang } from './i18n'

/** Where a trip's pages live: /demo for the demo, /trips/<id> otherwise. */
export const tripBase = (trip: Pick<Trip, 'id' | 'is_demo'>) => (trip.is_demo ? '/demo' : `/trips/${trip.id}`)

/** The demo can't be changed: forms, add rows and edit buttons are hidden. */
export const isReadOnly = (detail: Pick<TripDetail, 'trip'>) => detail.trip.is_demo

type Demo = {
  tripId: string
  /** Where its pages live: /demo, or /s/<token> for a read-only share link (build 8 step 6). */
  base: string
  /** A share link: the trip is loaded through it (names and prices as the link says). */
  share?: { token: string; showPrices: boolean }
  /** "See it as …": whose share the amounts are (a traveller id). */
  seeAs: string | null
  setSeeAs: (id: string) => void
}

export const DemoContext = createContext<Demo | null>(null)

export const useDemo = () => useContext(DemoContext)

/** The trip a page shows: the demo's inside /demo, the one in the address otherwise. */
export function useTripId(): string {
  const demo = useDemo()
  const { tripId = '' } = useParams()
  return demo?.tripId ?? tripId
}

/** Who "you" are: the signed-in person's traveller, or in the demo the one picked in "See it as". */
export function useViewer(detail: TripDetail | null | undefined, userId: string | undefined): string | null {
  const demo = useDemo()
  if (!detail) return null
  if (demo && detail.trip.is_demo) return demo.seeAs ?? demoDefault(detail)
  return viewerOf(detail, userId)
}

/** In the demo, you start as the first traveller (the one who planned it). */
export const demoDefault = (detail: Pick<TripDetail, 'travellers'>) =>
  [...detail.travellers].sort((a, b) => a.position - b.position)[0]?.id ?? null

/** Load the trip a page shows: through the share link when it's one, the usual way otherwise. */
export async function loadTrip(demo: Demo | null, tripId: string): Promise<TripDetail | null> {
  if (demo?.share) return sharedTrip(demo.share.token)
  const detail = await getTrip(tripId)
  if (!detail?.trip.is_demo || currentLang() !== 'fr') return detail
  try {
    const { demoFr } = await import('../lang/demoFr')
    return inWords(detail, demoFr)
  } catch {
    return detail // its French can't be fetched: the demo stays in English
  }
}

/** The demo with its own words in another language: names, notes of where a hotel is, kinds of food. */
export function inWords(d: TripDetail, words: Record<string, string>): TripDetail {
  const say = <T extends string | null>(text: T): T =>
    text !== null && Object.hasOwn(words, text) ? (words[text] as T) : text
  const named = <T extends { name: string }>(x: T): T => ({ ...x, name: say(x.name) })
  return {
    ...d,
    trip: { ...named(d.trip), home_city: say(d.trip.home_city) },
    places: d.places.map((p) => ({ ...named(p), country: say(p.country) })),
    items: d.items.map((i) => ({ ...named(i), food_kind: say(i.food_kind) })),
    options: d.options.map((o) => {
      const details = o.details
      if (!details || typeof details !== 'object' || Array.isArray(details)) return named(o)
      return {
        ...named(o),
        details: Object.fromEntries(
          Object.entries(details).map(([k, v]) => [
            k,
            (k === 'location' || k === 'type') && typeof v === 'string' ? say(v) : v,
          ]),
        ),
      }
    }),
    moments: d.moments?.map(named),
    rooms: d.rooms.map(named),
    legs: d.legs.map((l) => ({ ...l, from_name: say(l.from_name), to_name: say(l.to_name), via: say(l.via) })),
    dailyEstimates: d.dailyEstimates.map((e) => ({ ...e, label: say(e.label) })),
  }
}
