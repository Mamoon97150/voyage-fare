import { describe, expect, it, vi } from 'vitest'
import {
  daysMark,
  formatMinutes,
  formatWay,
  journeyMinutes,
  optionLines,
  subjectsFor,
  tabToDecide,
  wayTime,
} from './options'
import { AIRPORT_DATA } from './airportData'
import { offsetAt, readAirports } from './airports'
import type { Item, TripDetail, TripOption } from './trips'
import { parseRate } from './rates'
import { itemTitle } from './tripView'

// options.ts reaches demo.tsx, which loads the Supabase client: no settings on GitHub, so a stand-in.
vi.mock('./supabase', async () => (await import('../test/fakes')).supabaseModule)

const option = (over: Partial<TripOption>): TripOption =>
  ({
    id: 'o',
    item_id: 'f',
    trip_id: 't',
    name: 'x',
    amount: 100,
    currency: 'EUR',
    rate: 1,
    is_chosen: false,
    is_favourite: false,
    details: {},
    position: 0,
    ...over,
  }) as TripOption
const item = (over: Partial<Item>): Item =>
  ({
    id: 'i',
    trip_id: 't',
    place_id: null,
    kind: 'transport',
    name: 'x',
    status: 'idea',
    day_number: null,
    end_day_number: null,
    position: 0,
    ...over,
  }) as Item

const airports = readAirports(AIRPORT_DATA)
const fly = (fromAirport: string, leaves: string, toAirport: string, arrives: string, date = '2027-09-04') =>
  wayTime({ fromAirport, leaves, toAirport, arrives }, { airports, date })

describe('durations, with each airport’s time zone', () => {
  it.each([
    // from, to, date, what it takes, the days mark
    ['SXM', '12:32', 'BOG', '17:07', '2027-09-04', '5 h 35', ''],
    ['PTY', '07:24', 'SXM', '11:33', '2027-09-18', '3 h 09', ''],
    ['BOG', '16:50', 'MDE', '17:50', '2027-09-06', '1 h 00', ''],
    // Summer time: the same clocks, an hour apart.
    ['JFK', '19:00', 'CDG', '08:30', '2027-07-01', '7 h 30', ' +1'],
    ['JFK', '09:00', 'SXM', '14:00', '2027-01-15', '4 h 00', ''],
    ['JFK', '09:00', 'SXM', '14:00', '2027-07-15', '5 h 00', ''],
    // Across the Pacific: lands before it left on the clock, the same day, or the day before.
    ['NRT', '17:00', 'LAX', '10:30', '2027-09-04', '9 h 30', ''],
    ['HND', '00:05', 'LAX', '17:30', '2027-09-04', '9 h 25', ' −1'],
    // Too far for 9 hours: a day more.
    ['SXM', '13:00', 'BKK', '09:00', '2027-07-25', '33 h 00', ' +2'],
    ['sxm ', '12:32', 'bog', '17:07', '2027-09-04', '5 h 35', ''],
    // The night the clocks go back in Paris (31 Oct 2027).
    ['JFK', '20:00', 'CDG', '09:00', '2027-10-30', '8 h 00', ' +1'],
  ])('%s %s → %s %s, %s', (from, leaves, to, arrives, date, text, mark) => {
    const t = fly(from, leaves, to, arrives, date)
    expect([formatWay(t), daysMark(t), t.approx]).toEqual([text, mark, false])
  })

  it('an airport missing or unknown, or the list not there: the clocks, marked ≈', () => {
    expect(formatWay(fly('SXM', '12:32', '', '17:07'))).toBe('≈ 4 h 35')
    expect(formatWay(fly('SXM', '12:32', 'ZZZ', '17:07'))).toBe('≈ 4 h 35')
    expect(formatWay(wayTime({ fromAirport: 'SXM', toAirport: 'BOG', leaves: '12:32', arrives: '17:07' }))).toBe(
      '≈ 4 h 35',
    )
  })

  it('a bus, a train: the clocks, the next day, a time missing', () => {
    const bus = wayTime({ leaves: '19:00', arrives: '08:30' }, { mode: 'bus', airports })
    expect([formatWay(bus), daysMark(bus)]).toEqual(['13 h 30', ' +1'])
    expect(formatWay(wayTime({ leaves: '13:05' }))).toBe('—')
    expect(formatMinutes(380)).toBe('6 h 20')
    expect(formatMinutes(45)).toBe('45 min')
  })

  it('a round trip adds both ways; one missing or not sure means no total', () => {
    const out = fly('SXM', '12:32', 'BOG', '17:07')
    const back = fly('PTY', '07:24', 'SXM', '11:33')
    expect(journeyMinutes(out, back)).toBe(335 + 189)
    expect(journeyMinutes(out, null)).toBe(335)
    expect(journeyMinutes(out, wayTime({}))).toBeNull()
    expect(journeyMinutes(out, fly('PTY', '07:24', '', '11:33'))).toBeNull()
  })

  it('every zone in the list is one this browser knows', () => {
    const zones = new Set([...airports.values()].map((a) => a.zone))
    expect([...zones].filter((zone) => offsetAt(zone, 0) === null)).toEqual([])
    expect(airports.size).toBeGreaterThan(7500)
  })
})

function trip(over: Partial<TripDetail> = {}): TripDetail {
  return {
    trip: { id: 't', currency: 'COP', home_city: 'St Martin' },
    travellers: [
      { id: 'ana', user_id: 'u' },
      { id: 'bea', user_id: null },
      { id: 'cleo', user_id: null },
    ],
    places: [
      { id: 'c', name: 'Cartagena', nights: 4, position: 1 },
      { id: 'm', name: 'Medellín', nights: 3, position: 2 },
    ],
    items: [],
    options: [],
    legs: [],
    amounts: [],
    shares: [],
    rooms: [],
    roomOccupants: [],
    ...over,
  } as unknown as TripDetail
}

describe('options side by side', () => {
  const at = (fromAirport: string, leaves: string, toAirport: string, arrives: string) => ({
    fromAirport,
    leaves,
    toAirport,
    arrives,
  })
  const flights = item({ id: 'f', name: 'St Martin ⇄ Cartagena' })
  const detail = trip({
    items: [flights],
    legs: [
      { item_id: 'f', leg_number: 1, after_place_id: null, position: 0 },
      { item_id: 'f', leg_number: 2, after_place_id: 'm', position: 1 },
    ] as TripDetail['legs'],
    options: [
      option({
        id: 'avianca',
        amount: 1470,
        rate: 3900,
        details: { out: at('SXM', '07:10', 'CTG', '16:50'), back: at('CTG', '11:30', 'SXM', '20:25') },
      }),
      option({
        id: 'copa',
        amount: 1560,
        rate: 3900,
        details: { out: at('SXM', '13:05', 'CTG', '19:25'), back: at('CTG', '08:40', 'SXM', '15:45') },
      }),
      option({ id: 'idea', amount: null, details: {} }),
    ],
    shares: [
      { item_id: 'f', traveller_id: 'ana', fraction: 1 / 3 },
      { item_id: 'f', traveller_id: 'bea', fraction: 1 / 3 },
      { item_id: 'f', traveller_id: 'cleo', fraction: 1 / 3 },
    ] as TripDetail['shares'],
  })

  it('your share in the trip currency, the gap to the cheapest, the tags', () => {
    const lines = optionLines(detail, flights, 'ana', 'mine', 'cheapest', airports)
    expect(lines.map((l) => [l.option.id, l.share, l.more, l.cheapest, l.fastest])).toEqual([
      ['avianca', 1911000, 0, true, false],
      ['copa', 2028000, 117000, false, true],
      ['idea', null, null, false, false], // no price: last, a dash
    ])
  })

  it('sorted by speed: the fastest first, the untimed last', () => {
    expect(optionLines(detail, flights, 'ana', 'mine', 'fastest', airports).map((l) => l.option.id)).toEqual([
      'copa',
      'avianca',
      'idea',
    ])
  })

  it('a flight without its airports is never the fastest', () => {
    const options = detail.options.map((o) =>
      o.id === 'copa' ? { ...o, details: { out: { leaves: '13:05', arrives: '13:35' } } } : o,
    )
    const lines = optionLines({ ...detail, options }, flights, 'ana', 'mine', 'fastest', airports)
    expect(lines.some((l) => l.fastest)).toBe(false)
  })

  it('total: the whole price', () => {
    expect(optionLines(detail, flights, 'ana', 'total')[0].share).toBe(5733000)
  })
})

describe('Compare’s pages', () => {
  const flights = item({ id: 'f', name: 'St Martin ⇄ Cartagena' })
  const bus = item({ id: 'b', name: 'Cartagena → Medellín' })
  const insurance = item({ id: 'ins', kind: 'insurance' })
  const stayC = item({ id: 'sc', kind: 'housing', place_id: 'c', name: 'Casa Lola' })
  const ferry = item({ id: 'fe', kind: 'transport', place_id: 'c', name: 'Ferry to the islands' })
  const detail = trip({
    items: [bus, flights, insurance, stayC, ferry],
    legs: [
      { item_id: 'f', leg_number: 1, after_place_id: null, position: 0 },
      { item_id: 'b', leg_number: 1, after_place_id: 'c', position: 0 },
      { item_id: 'f', leg_number: 2, after_place_id: 'm', position: 1 },
    ] as TripDetail['legs'],
    options: [option({ item_id: 'sc', is_chosen: true })],
  })

  it('Travel: one page per journey, in route order', () => {
    expect(subjectsFor(detail, 'travel').map((s) => [s.title, s.note])).toEqual([
      ['St Martin ⇄ Cartagena', 'Round trip'],
      ['Cartagena → Medellín', 'One way'],
    ])
  })

  it('Stay: one page per place, empty ones included', () => {
    expect(subjectsFor(detail, 'stay').map((s) => [s.title, s.items.map((i) => i.id)])).toEqual([
      ['Cartagena', ['sc']],
      ['Medellín', []],
    ])
  })

  it('a ferry inside a place is “Around”, not Travel', () => {
    expect(subjectsFor(detail, 'around')[0].items.map((i) => i.id)).toEqual(['fe'])
  })

  it('a dot where something is still to decide', () => {
    expect(tabToDecide(detail, 'travel')).toBe(true) // no option chosen for the tickets
    expect(tabToDecide(detail, 'stay')).toBe(false) // Casa Lola is chosen
  })
})

describe('what a line is called', () => {
  const spa = item({ id: 's', kind: 'activity', name: 'Spa' })
  const base = trip({ items: [spa] })

  it('once chosen, what was chosen; the decision underneath', () => {
    expect(
      itemTitle({ ...base, options: [option({ item_id: 's', name: 'Spa Bonanova', is_chosen: true })] }, spa),
    ).toEqual({ title: 'Spa Bonanova', decision: 'Spa' })
  })

  it('nothing chosen, or the same name: unchanged', () => {
    expect(itemTitle({ ...base, options: [option({ item_id: 's', name: 'Spa Bonanova' })] }, spa)).toEqual({
      title: 'Spa',
      decision: null,
    })
    expect(itemTitle({ ...base, options: [option({ item_id: 's', name: 'spa ', is_chosen: true })] }, spa)).toEqual({
      title: 'Spa',
      decision: null,
    })
  })

  it('a ticket keeps its route', () => {
    const t = item({ id: 'f', name: 'Bogotá → Medellín' })
    const d = trip({
      legs: [{ item_id: 'f', leg_number: 1 }] as TripDetail['legs'],
      options: [option({ item_id: 'f', name: 'Avianca', is_chosen: true })],
    })
    expect(itemTitle(d, t).title).toBe('Bogotá → Medellín')
  })
})

describe('reading a rate as typed (review 13 Nov)', () => {
  it('any number of decimals', () => {
    expect(parseRate('1.1531')).toBe(1.1531)
    expect(parseRate('1,1531')).toBe(1.1531)
    expect(parseRate('115,13')).toBe(115.13)
    expect(parseRate('3 645')).toBe(3645)
  })

  it('“1.153”: the one closer to the rate shown', () => {
    expect(parseRate('1.153', 1.1068)).toBe(1.153)
    expect(parseRate('3.645', 3645)).toBe(3645)
    expect(parseRate('1.153')).toBe(1.153)
  })

  it('not a rate', () => {
    expect(parseRate('abc')).toBeNull()
    expect(parseRate('0')).toBeNull()
    expect(parseRate('1.')).toBeNull()
  })
})
