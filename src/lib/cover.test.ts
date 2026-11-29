import { describe, expect, it, vi } from 'vitest'
import { homeEnds, nextUp } from './cover'
import type { TripDetail } from './trips'

// No Supabase settings on GitHub: the cover only needs the rules.
vi.mock('./supabase', () => ({ supabase: {} }))

const today = '2026-11-28'
const place = (id: string, name: string, position: number, nights = 3) => ({ id, name, position, nights })
const item = (id: string, over = {}) => ({
  id,
  name: id,
  kind: 'activity',
  status: 'idea',
  place_id: 'p1',
  day_number: 1,
  position: 1,
  due_on: null,
  moment_id: null,
  ...over,
})
const opt = (item_id: string, is_chosen = false) => ({ id: item_id + is_chosen + Math.random(), item_id, is_chosen })
const stay1 = item('Hotel', { kind: 'housing' })
const stay2 = item('Ryokan', { kind: 'housing', place_id: 'p2' })
const trip = (over = {}) =>
  ({
    trip: { id: 't', is_demo: false, start_date: '2027-01-01', end_date: '2027-01-10', home_city: 'Paris' },
    places: [place('p2', 'Kyoto', 2), place('p1', 'Tokyo', 1)],
    items: [stay1, stay2],
    options: [],
    legs: [],
    itemLeft: [],
    moments: [],
    ...over,
  }) as unknown as TripDetail

describe('what’s next on the cover', () => {
  it('a payment due within 30 days comes first, even before where to sleep', () => {
    const due = item('Agency', { due_on: '2026-12-10', status: 'booked', place_id: null })
    expect(nextUp(trip({ items: [due] }), today)?.text).toMatch(/^pay Agency, due/)
  })
  it('late is said; far away, paid, or nothing left doesn’t count', () => {
    const due = (over: object) => item('Agency', { due_on: '2026-12-10', status: 'booked', place_id: null, ...over })
    const text = (over: object, more = {}) => nextUp(trip({ items: [stay1, stay2, due(over)], ...more }), today)?.text
    expect(text({ due_on: '2026-11-20' })).toMatch(/^pay Agency, was due/)
    expect(text({ due_on: '2027-03-01' })).toMatch(/settled/)
    expect(text({ status: 'paid' })).toMatch(/settled/)
    expect(text({}, { itemLeft: [{ item_id: 'Agency', left_to_pay: 0 }] })).toMatch(/settled/)
  })
  it('the first place with nowhere to sleep, in the trip’s order', () => {
    expect(nextUp(trip({ items: [] }), today)).toEqual({ text: 'Tokyo, where we sleep', to: '#place-p1' })
    expect(nextUp(trip({ items: [stay1] }), today)?.text).toBe('Kyoto, where we sleep')
  })
  it('a stay with options and none chosen: to Compare', () => {
    const asked = item('Where we sleep', { kind: 'housing' })
    const next = nextUp(trip({ items: [asked, stay2], options: [opt('Where we sleep')] }), today)
    expect(next?.text).toBe('Tokyo, where we sleep')
    expect(next?.to).toContain('/compare?tab=stay')
  })
  it('then several options and none chosen; one chosen is settled', () => {
    const items = [stay1, stay2, item('Saturday dinner', { kind: 'restaurant', place_id: 'p2' })]
    const two = [opt('Saturday dinner'), opt('Saturday dinner')]
    expect(nextUp(trip({ items, options: two }), today)?.text).toBe('Kyoto, Saturday dinner')
    expect(nextUp(trip({ items, options: [...two, opt('Saturday dinner', true)] }), today)?.text).toMatch(/settled/)
  })
  it('then a moment with nothing picked; ideas in it don’t count as picked', () => {
    const moments = [{ id: 'm', name: 'Morning', place_id: 'p1', day_number: 2, position: 1 }]
    const idea = item('Fort', { moment_id: 'm', day_number: null })
    const next = nextUp(trip({ items: [stay1, stay2, idea], moments }), today)
    expect(next).toEqual({ text: 'Day 2, Morning', to: '/trips/t/compare?tab=days&page=p1&day=2' })
    expect(nextUp(trip({ items: [stay1, stay2, { ...idea, day_number: 2 }], moments }), today)?.to).toBeNull()
  })
  it('nothing left: settled, with the days to go; over: nothing', () => {
    expect(nextUp(trip(), today)).toEqual({ text: 'everything’s settled · in 34 days', to: null })
    const over = { trip: { id: 't', is_demo: false, start_date: '2026-09-04', end_date: '2026-09-18' }, items: [] }
    expect(nextUp(trip(over), today)).toBeNull()
  })
})

describe('home at both ends', () => {
  const leg = (from_name: string, to_name: string, after_place_id: string | null) => ({
    from_name,
    to_name,
    after_place_id,
  })
  it('leaves from home and comes back', () => {
    const legs = [leg('paris', 'Tokyo', null), leg('Kyoto', 'Paris', 'p2')]
    expect(homeEnds(trip({ legs }))).toEqual({ start: true, end: true })
  })
  it('one way, no home city, or going back from another place', () => {
    expect(homeEnds(trip({ legs: [leg('Paris', 'Tokyo', null)] }))).toEqual({ start: true, end: false })
    expect(homeEnds(trip({ legs: [leg('Tokyo', 'Paris', 'p1')] }))).toEqual({ start: false, end: false })
    const nowhere = { trip: { id: 't', is_demo: false, home_city: null }, legs: [leg('Paris', 'Tokyo', null)] }
    expect(homeEnds(trip(nowhere))).toEqual({ start: false, end: false })
  })
})
