// Options: the candidates for one item, side by side on Compare (mockups 2 and 10).
// The database keeps their kind-specific details in options.details; this file reads them,
// works out durations, shares and the order, and groups items into Compare's pages.
import { plural } from './tripText'
import { tr } from './i18n'
import { tripBase } from './demo'
import type { Item, ItemKind, Place, RoomInput, TicketMode, TripDetail, TripOption } from './trips'
import { kmBetween, offsetAt, type Airports } from './airports'
import { addDays, formatShortDates } from './tripText'
import { legsAfter, type Mode } from './tripView'

/** One way of a journey, as typed: times as printed on the ticket ("13:05"). */
export type Way = {
  fromAirport?: string
  toAirport?: string
  leaves?: string
  arrives?: string
  stops?: number
  via?: string
}

export type JourneyDetails = {
  mode?: TicketMode
  /** Two one-way tickets as one choice: a price for each, added up (13 Nov decision). */
  prices?: [number, number]
  out?: Way
  back?: Way
  bag?: boolean
  refundable?: boolean
}

export type StayDetails = {
  type?: string
  /** How beautiful the place is, 1 to 5, in the organizer's eyes (12 Nov decision). */
  looks?: number
  /** The location in her own words: "great area", "far from everything". */
  location?: string
  breakfast?: boolean
  freeCancellation?: boolean
}

export type OptionDetails = JourneyDetails & StayDetails

export const detailsOf = (o: Pick<TripOption, 'details'>): OptionDetails =>
  o.details && typeof o.details === 'object' && !Array.isArray(o.details) ? (o.details as OptionDetails) : {}

/** The chosen option of a line a package covers (build 6): it has no price of its own. */
export const isCovered = (item: Pick<Item, 'package_id' | 'status'>, option: Pick<TripOption, 'is_chosen'>) =>
  option.is_chosen && !!item.package_id && item.status !== 'dropped'

// ── Durations, from the times and each airport's time zone (1 Dec) ───────────

const minutesOf = (t?: string) => {
  const m = t && /^(\d{1,2}):(\d{2})$/.exec(t.trim())
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

const DAY = 24 * 60
/** Nothing flies faster than this, wind included: a shorter duration means a day more. */
const MAX_KMH = 1100

export type WayTime = {
  minutes: number | null
  /** A flight without both its airports: the clock times only, a time difference may skew it. */
  approx: boolean
  /** Days between leaving and arriving on the calendar: 1 is "+1". */
  days: number
}

export type WayContext = { mode?: TicketMode | null; airports?: Airports | null; date?: string | null }

/** How long one way takes; an arrival "earlier" than the departure is another day. */
export function wayTime(way: Way | undefined, { mode = 'plane', airports, date }: WayContext = {}): WayTime {
  const a = minutesOf(way?.leaves)
  const b = minutesOf(way?.arrives)
  if (a === null || b === null) return { minutes: null, approx: false, days: 0 }
  const clock = b > a ? b - a : b + DAY - a
  const plain = { minutes: clock, days: b > a ? 0 : 1 }
  // Only planes have airports: codes left from before the mode changed don't count.
  if (mode !== 'plane') return { ...plain, approx: false }
  const airport = (code?: string) => airports?.get(code?.trim().toUpperCase() ?? '')
  const from = airport(way?.fromAirport)
  const to = airport(way?.toAirport)
  if (!from || !to) return { ...plain, approx: true }
  // The day matters for summer time; without one, today's.
  const local = Date.parse(`${date ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`) + a * 60000
  const guess = offsetAt(from.zone, local)
  const leaving = guess === null ? null : offsetAt(from.zone, local - guess * 60000)
  if (leaving === null) return { ...plain, approx: true }
  const left = local - leaving * 60000
  const start = offsetAt(to.zone, left)
  if (start === null) return { ...plain, approx: true }
  const least = (kmBetween(from, to) / MAX_KMH) * 60
  const lasting = (offset: number) => {
    let m = (((b - a + leaving - offset) % DAY) + DAY) % DAY || DAY
    while (m < least) m += DAY
    return m
  }
  // The clocks there when it lands, not when it leaves.
  const landing = offsetAt(to.zone, left + lasting(start) * 60000) ?? start
  const minutes = lasting(landing)
  return { minutes, approx: false, days: Math.floor((a + minutes + landing - leaving) / DAY) }
}

/** "+1", "+2", or "−1" when it lands the day before (across the Pacific). */
export const daysMark = (t: WayTime) => (t.days > 0 ? ` +${t.days}` : t.days < 0 ? ` −${-t.days}` : '')

export function formatMinutes(m: number | null): string {
  if (m === null) return '—'
  const h = Math.floor(m / 60)
  const min = m % 60
  return h === 0 ? tr('{0} min', min) : `${h} h ${String(min).padStart(2, '0')}`
}

export const formatWay = (t: WayTime) => `${t.approx ? '≈ ' : ''}${formatMinutes(t.minutes)}`

/** Out + back, or null when a way is missing a time or isn't sure (it then can't be "fastest"). */
export function journeyMinutes(out: WayTime, back: WayTime | null): number | null {
  if (out.minutes === null || out.approx) return null
  if (!back) return out.minutes
  return back.minutes === null || back.approx ? null : out.minutes + back.minutes
}

// ── Prices: your share, or the whole price ────────────────────────────────────

/** The option's price in the trip currency. Null when it has no price yet (a dash, BR-4). */
export const optionPrice = (o: Pick<TripOption, 'amount' | 'rate'>) =>
  o.amount === null ? null : Math.round(Number(o.amount) * Number(o.rate) * 100) / 100

/** Your part of an option: the item's split applies to whichever option is chosen. */
function optionShare(detail: TripDetail, o: TripOption, viewer: string | null, mode: Mode): number | null {
  const price = optionPrice(o)
  if (price === null || mode === 'total' || !viewer) return price
  const share = detail.shares.find((s) => s.item_id === o.item_id && s.traveller_id === viewer)
  if (share) return Math.round(Number(share.fraction) * price * 100) / 100
  // Shares only exist for the chosen option's item; an item no one chose yet splits equally.
  return Math.round((price / Math.max(detail.travellers.length, 1)) * 100) / 100
}

export type Sort = 'cheapest' | 'fastest'

export type OptionLine = {
  option: TripOption
  details: OptionDetails
  share: number | null
  /** Above the cheapest, in the same terms (your share or total). */
  more: number | null
  /** Each way of a journey; back only for a round trip. */
  out: WayTime
  back: WayTime | null
  minutes: number | null
  cheapest: boolean
  fastest: boolean
}

export function optionLines(
  detail: TripDetail,
  item: Item,
  viewer: string | null,
  mode: Mode,
  sort: Sort = 'cheapest',
  airports: Airports | null = null,
): OptionLine[] {
  const leg = (n: number) => detail.legs.find((l) => l.item_id === item.id && l.leg_number === n)
  const roundTrip = !!leg(2)
  const dateOf = (n: number) => {
    const day = leg(n)?.day_number
    return detail.trip.start_date ? addDays(detail.trip.start_date, day ? day - 1 : 0) : null
  }
  const lines = detail.options
    .filter((o) => o.item_id === item.id)
    .map((option) => {
      const details = detailsOf(option)
      const time = (way: Way | undefined, n: number) =>
        wayTime(way, { mode: details.mode ?? ((leg(1)?.mode ?? 'plane') as TicketMode), airports, date: dateOf(n) })
      const out = time(details.out, 1)
      const back = roundTrip ? time(details.back, 2) : null
      return {
        option,
        details,
        out,
        back,
        share: optionShare(detail, option, viewer, mode),
        minutes: item.kind === 'transport' ? journeyMinutes(out, back) : null,
      }
    })
  const priced = lines.filter((l) => l.share !== null).map((l) => l.share as number)
  const low = priced.length ? Math.min(...priced) : null
  const timed = lines.filter((l) => l.minutes !== null).map((l) => l.minutes as number)
  const quick = timed.length > 1 ? Math.min(...timed) : null
  const out = lines.map((l) => ({
    ...l,
    more: l.share !== null && low !== null ? Math.round((l.share - low) * 100) / 100 : null,
    cheapest: priced.length > 1 && l.share === low,
    fastest: quick !== null && l.minutes === quick,
  }))
  const byPrice = (a: OptionLine, b: OptionLine) =>
    (a.share ?? Infinity) - (b.share ?? Infinity) || a.option.position - b.option.position
  const byTime = (a: OptionLine, b: OptionLine) => (a.minutes ?? Infinity) - (b.minutes ?? Infinity) || byPrice(a, b)
  return out.sort(sort === 'fastest' ? byTime : byPrice)
}

// ── Compare's pages: a tab per category, a page per journey or place ─────────

export type Tab = 'travel' | 'stay' | 'around' | 'activities' | 'food' | 'days'

export const TABS: { key: Tab; label: string; kinds: ItemKind[] }[] = [
  { key: 'travel', label: tr('Travel'), kinds: ['transport'] },
  { key: 'stay', label: tr('Stay'), kinds: ['housing'] },
  { key: 'around', label: tr('Getting around'), kinds: ['car_rental', 'transport'] },
  { key: 'activities', label: tr('Activities'), kinds: ['activity'] },
  { key: 'food', label: tr('Food'), kinds: ['restaurant'] },
]

/** Days (28 Nov) takes the place of Activities and Food, once the database has moments. */
export const tabsFor = (detail: Pick<TripDetail, 'moments'>) =>
  detail.moments ? [...TABS.filter((t) => t.key !== 'activities' && t.key !== 'food'), DAYS] : TABS
const DAYS: (typeof TABS)[number] = { key: 'days', label: tr('Days'), kinds: ['activity', 'restaurant'] }
/** The tab asked for; an old link to Activities or Food lands on Days. */
export function tabOr(detail: Pick<TripDetail, 'moments'>, key: string | null): Tab {
  const asked = detail.moments && (key === 'activities' || key === 'food') ? 'days' : key
  return tabsFor(detail).find((t) => t.key === asked)?.key ?? 'travel'
}

export type Subject = {
  key: string
  /** "St Martin ⇄ Cartagena", "Cartagena". */
  title: string
  /** "Round trip", "4 nights", "Whole trip". */
  note: string
  items: Item[]
  place: Place | null
}

const tabOf = (item: Item): Tab | null => {
  if (item.kind === 'transport') return item.place_id ? 'around' : 'travel'
  if (item.kind === 'housing') return 'stay'
  if (item.kind === 'car_rental') return 'around'
  if (item.kind === 'activity') return 'activities'
  if (item.kind === 'restaurant') return 'food'
  return null // insurance, other: not compared for now
}

/**
 * Travel: one page per journey (a ticket with its route), in route order (13 Nov decision).
 * The other tabs: one page per place, then the whole trip when it has something.
 */
export function subjectsFor(detail: TripDetail, tab: Tab): Subject[] {
  const items = detail.items.filter((i) =>
    tab === 'days' ? i.kind === 'activity' || i.kind === 'restaurant' : tabOf(i) === tab,
  )
  if (tab === 'travel') {
    const ordered = [null, ...detail.places.map((p) => p.id)].flatMap((gap) =>
      legsAfter(detail, gap)
        .filter((l) => l.leg.leg_number === 1)
        .map((l) => l.item),
    )
    const withoutRoute = items.filter((i) => !ordered.includes(i))
    return [...ordered, ...withoutRoute].map((item) => {
      const roundTrip = detail.legs.some((l) => l.item_id === item.id && l.leg_number === 2)
      return {
        key: item.id,
        title: item.name,
        note: roundTrip ? tr('Round trip') : tr('One way'),
        items: [item],
        place: null,
      }
    })
  }
  // Each place's dates, from the trip's start and the nights before it.
  const ordered = [...detail.places].sort((a, b) => a.position - b.position)
  const offset = new Map<string, number>()
  ordered.reduce((n, p) => (offset.set(p.id, n), n + (p.nights ?? 0)), 0)
  const start = detail.trip.start_date
  const pages: Subject[] = detail.places.map((place) => ({
    key: place.id,
    title: place.name,
    note: [
      place.nights ? plural(place.nights, 'night') : tr('nights not set'),
      start && place.nights
        ? formatShortDates(
            addDays(start, offset.get(place.id) ?? 0),
            addDays(start, (offset.get(place.id) ?? 0) + place.nights),
          )
        : null,
    ]
      .filter(Boolean)
      .join(' · '),
    items: items.filter((i) => i.place_id === place.id),
    place,
  }))
  const whole = items.filter((i) => !i.place_id)
  if (whole.length)
    pages.push({ key: 'trip', title: tr('Whole trip'), note: tr('not tied to a place'), items: whole, place: null })
  return pages
}

/** The first place whose stay has several options and none chosen. */
export const stayToChoose = (detail: TripDetail): string | undefined =>
  subjectsFor(detail, 'stay').find((s) =>
    s.items.some((i) => i.status === 'idea' && detail.options.filter((o) => o.item_id === i.id).length > 1),
  )?.key

/** A tab gets a mustard dot when something in it is still to decide: an item with no chosen option. */
export function tabToDecide(detail: TripDetail, tab: Tab): boolean {
  if (tab === 'days') {
    // Several options and none chosen, or a moment with nothing picked.
    const open = detail.items.some(
      (i) =>
        i.status !== 'dropped' &&
        (i.kind === 'activity' || i.kind === 'restaurant') &&
        (i.day_number !== null || !i.moment_id) &&
        optionCount(detail, i) >= 2 &&
        !detail.options.some((o) => o.item_id === i.id && o.is_chosen),
    )
    const empty = (m: { id: string }) =>
      !detail.items.some((i) => i.moment_id === m.id && i.day_number !== null && i.status !== 'dropped')
    return open || (detail.moments ?? []).some(empty)
  }
  return detail.items.some(
    (i) => i.status !== 'dropped' && tabOf(i) === tab && !detail.options.some((o) => o.item_id === i.id && o.is_chosen),
  )
}

export const optionCount = (detail: Pick<TripDetail, 'options'>, item: Item) =>
  detail.options.filter((o) => o.item_id === item.id).length

/** Where an item lives on Compare: its tab and its page (for "Open in Compare" links). */
export function compareLink(detail: TripDetail, item: Item): string | null {
  const own = tabOf(item)
  if (!own) return null
  const tab = detail.moments && (own === 'activities' || own === 'food') ? 'days' : own
  const page = subjectsFor(detail, tab).find((s) => s.items.some((i) => i.id === item.id))
  return `${tripBase(detail.trip)}/compare?tab=${tab}${page ? `&page=${page.key}` : ''}${tab === 'days' && item.day_number ? `&day=${item.day_number}` : ''}`
}

/** A stay option's rooms (SR-4), in order, with who sleeps in each. None: one price, split equally. */
export function roomsOf(detail: Pick<TripDetail, 'rooms' | 'roomOccupants'>, optionId: string): RoomInput[] {
  return detail.rooms
    .filter((r) => r.option_id === optionId)
    .sort((a, b) => a.position - b.position)
    .map((r) => ({
      name: r.name,
      amount: Number(r.amount),
      occupants: detail.roomOccupants.filter((o) => o.room_id === r.id).map((o) => o.traveller_id),
    }))
}
