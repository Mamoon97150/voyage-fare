import { momentName } from './moments'
// The trip page's cover (mockup cover-v7, 28 Nov): what's next to settle, and whether the trip
// starts and ends at home.
import { tr } from './i18n'
import { compareLink, optionCount } from './options'
import { tripBase } from './demo'
import { needsStay } from './itemDetails'
import { countdown } from './shelf'
import { addDays, shortDay } from './tripText'
import type { TripDetail } from './trips'

export type Next = { text: string; to: string | null }

/** Before this many days, a payment isn't "soon". */
const SOON = 30

/**
 * The first thing to settle: a payment due soon (or late), a place with nowhere to sleep, a line
 * with several options and none chosen, a moment with nothing picked. Nothing left: it says so.
 * A trip that's over has nothing next.
 */
export function nextUp(detail: TripDetail, today: string): Next | null {
  const { start_date, end_date } = detail.trip
  const last = end_date ?? start_date
  if (last && last < today) return null
  const base = tripBase(detail.trip)
  const places = [...detail.places].sort((a, b) => a.position - b.position)
  const rank = new Map(places.map((p, i) => [p.id, i]))
  const items = detail.items
    .filter((i) => i.status !== 'dropped')
    .sort(
      (a, b) =>
        (rank.get(a.place_id ?? '') ?? -1) - (rank.get(b.place_id ?? '') ?? -1) ||
        (a.day_number ?? 999) - (b.day_number ?? 999) ||
        a.position - b.position,
    )
  const placeName = (id: string | null) => places.find((p) => p.id === id)?.name
  const within = (id: string | null, text: string) => (placeName(id) ? `${placeName(id)}, ${text}` : text)
  const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

  const due = items
    .filter((i) => i.due_on && i.due_on <= addDays(today, SOON) && i.status !== 'paid')
    .filter((i) => {
      const left = detail.itemLeft.find((l) => l.item_id === i.id)?.left_to_pay
      return left === undefined || left === null || Number(left) > 0
    })
    .sort((a, b) => (a.due_on as string).localeCompare(b.due_on as string))[0]
  if (due) {
    const late = (due.due_on as string) < today
    return {
      text: tr(late ? 'pay {0}, was due {1}' : 'pay {0}, due {1}', due.name, shortDay(due.due_on as string)),
      to: `${base}/who-paid`,
    }
  }

  for (const p of places) {
    if (needsStay(detail.items, p.id, p.nights))
      return { text: tr('{0}, where we sleep', p.name), to: `#place-${p.id}` }
    const stay = items.find(
      (i) =>
        i.place_id === p.id &&
        i.kind === 'housing' &&
        optionCount(detail, i) > 0 &&
        !detail.options.some((o) => o.item_id === i.id && o.is_chosen),
    )
    if (stay) return { text: tr('{0}, where we sleep', p.name), to: compareLink(detail, stay) }
  }

  const open = items.find(
    (i) =>
      // An idea waiting in a moment isn't a question yet.
      !(i.moment_id && i.day_number === null) &&
      optionCount(detail, i) >= 2 &&
      !detail.options.some((o) => o.item_id === i.id && o.is_chosen),
  )
  if (open) return { text: within(open.place_id, open.name), to: compareLink(detail, open) }

  const empty = [...(detail.moments ?? [])]
    .sort((a, b) => a.day_number - b.day_number || a.position - b.position)
    .find((m) => !items.some((i) => i.moment_id === m.id && i.day_number !== null))
  if (empty)
    return {
      text: tr('Day {0}, {1}', empty.day_number, momentName(empty)),
      to: `${base}/compare?tab=days&page=${empty.place_id}&day=${empty.day_number}`,
    }

  // Nothing to settle in a trip that's still empty isn't "settled".
  if (items.length === 0) return null
  const days = start_date && start_date > today ? daysBetween(today, start_date) : null
  return {
    text: days === null ? tr('everything’s settled') : tr('everything’s settled · {0}', lower(countdown(days))),
    to: null,
  }
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

const same = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.trim().toLowerCase() === b.trim().toLowerCase()

/** The journey leaves from home; and it ends there too. */
export function homeEnds(detail: Pick<TripDetail, 'trip' | 'legs' | 'places'>): { start: boolean; end: boolean } {
  const home = detail.trip.home_city
  const last = [...detail.places].sort((a, b) => a.position - b.position).at(-1)
  return {
    start: detail.legs.some((l) => l.after_place_id === null && same(l.from_name, home)),
    end: Boolean(last) && detail.legs.some((l) => l.after_place_id === last?.id && same(l.to_name, home)),
  }
}
