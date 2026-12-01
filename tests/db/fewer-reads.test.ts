// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { ids, seedTrip } from './fixture'
import { actAs, createDb, one, rows } from './helpers'

// One read for a whole trip (1 Dec): exactly what the many reads gave, for everyone who may ask.
let db: PGlite
const demo = '10000000-0000-0000-0000-0000000000d1'
const theirs = '10000000-0000-0000-0000-0000000000d2'
const friend = '00000000-0000-0000-0000-0000000000a3'
const people = {
  owner: { user: ids.owner },
  friend: { user: friend },
  stranger: { user: ids.stranger },
  visitor: 'anon' as const,
}
const file = (name: string) => readFileSync(join(import.meta.dirname, '../../supabase/migrations', name), 'utf8')

beforeAll(async () => {
  db = await createDb()
  await seedTrip(db)
  await db.exec(`
    insert into auth.users (id) values ('${friend}');
    insert into public.trips (id, name, currency, is_demo, created_by, start_date, end_date) values
      ('${demo}', 'Demo', 'EUR', true, '${ids.owner}', current_date - 1, current_date + 3),
      ('${theirs}', 'Theirs', 'EUR', false, '${ids.stranger}', null, null);
    insert into public.travellers (trip_id, name, position, user_id) values
      ('${demo}', 'Eva', 1, null), ('${demo}', 'Gil', 2, null),
      ('${theirs}', 'Zoe', 1, '${ids.stranger}'), ('${theirs}', 'Max', 2, null);
    insert into public.trip_members (trip_id, user_id, role) values
      ('${ids.trip}', '${ids.owner}', 'owner'), ('${ids.trip}', '${friend}', 'editor'),
      ('${theirs}', '${ids.stranger}', 'owner') on conflict do nothing;
    update public.travellers set user_id = '${ids.owner}' where id = '${ids.ana}';
    update public.travellers set user_id = '${friend}' where id = '${ids.bea}';
    insert into public.places (trip_id, name, nights, position) values ('${demo}', 'Rome', 2, 1);
    insert into public.items (trip_id, kind, category, name, status, day_number, actual_amount, actual_currency, paid_by)
      select '${demo}', 'activity', 'activities', 'Vespa', 'paid', 2, 90, 'EUR', t.id
      from public.travellers t where t.trip_id = '${demo}' and t.name = 'Eva';
    insert into public.repayments (trip_id, from_traveller, to_traveller, amount, paid_on)
      values ('${ids.trip}', '${ids.dana}', '${ids.ana}', 12.34, current_date);
    update public.items set due_on = current_date + 5 where id = '${ids.flat}';
  `)
  // What was there before, beside the new.
  const before = file('20261129075511_trip_pictures.sql')
  const cards = before.slice(before.indexOf('create function public.trip_cards()'))
  await db.exec(cards.replaceAll('public.trip_cards', 'public.old_trip_cards'))
  const engine = file('20261112195224_budget_engine.sql')
  const at = engine.indexOf('create view public.v_traveller_shares')
  await db.exec(
    engine.slice(at, engine.indexOf(';', at) + 1).replace('public.v_traveller_shares', 'public.old_traveller_shares'),
  )
  await db.exec('grant select on public.old_traveller_shares to anon, authenticated')
})

const PAGE: [string, string][] = [
  ['travellers', 'travellers'], ['places', 'places'], ['items', 'items'], ['options', 'options'],
  ['legs', 'item_legs'], ['amounts', 'v_item_amounts'], ['shares', 'v_item_shares'],
  ['travellerShares', 'old_traveller_shares'], ['placeTotals', 'v_budget_by_place'],
  ['travellerPlaceTotals', 'v_traveller_by_place'], ['rooms', 'rooms'], ['roomOccupants', 'room_occupants'],
  ['dailyEstimates', 'daily_estimates'], ['estimatePeople', 'v_daily_estimate_people'],
  ['estimateChecks', 'v_daily_estimate_checks'], ['payments', 'payments'], ['itemLeft', 'v_item_left'],
  ['files', 'item_files'], ['bills', 'v_item_bills'], ['moments', 'moments'],
] // prettier-ignore
const MONEY: [string, string][] = [
  ['categories', 'v_budget_by_category'], ['travellerCategories', 'v_traveller_by_category'],
  ['balances', 'v_traveller_balances'], ['repayments', 'repayments'], ['parties', 'v_party_balances'],
  ['between', 'v_group_between'],
] // prettier-ignore
const sorted = (list: unknown[]) => list.map((x) => JSON.stringify(x)).sort()
const each = async (table: string, trip: string) =>
  (await rows<{ j: unknown }>(db, `select to_jsonb(x) as j from public.${table} x where trip_id = $1`, [trip])).map(
    (r) => r.j,
  )

describe.each(Object.entries(people))('%s', (name, who) => {
  it.each([
    ['the trip', ids.trip],
    ['the demo', demo],
    ['someone else’s trip', theirs],
  ])('%s: the same as the many reads', async (_what, trip) => {
    await actAs(db, who)
    const { page } = await one<{ page: Record<string, unknown> | null }>(db, 'select trip_page($1) as page', [trip])
    const { money } = await one<{ money: Record<string, unknown[]> }>(db, 'select trip_money($1) as money', [trip])
    const seen = await rows<{ j: unknown }>(db, 'select to_jsonb(t) as j from trips t where id = $1', [trip])
    const may = trip === demo || (trip === ids.trip ? ['owner', 'friend'].includes(name) : name === 'stranger')
    expect(seen).toHaveLength(may ? 1 : 0)
    if (!may) {
      expect(page).toBeNull()
      for (const list of Object.values(money)) expect(list).toEqual([])
    } else {
      expect(page!.trip).toEqual(seen[0].j)
      const budget = await one<{ j: unknown }>(db, 'select to_jsonb(b) as j from v_trip_budget b where trip_id = $1', [
        trip,
      ])
      expect(page!.budget).toEqual(budget.j)
      for (const [key, table] of PAGE)
        expect([key, sorted(page![key] as unknown[])]).toEqual([key, sorted(await each(table, trip))])
      for (const [key, table] of MONEY)
        expect([key, sorted(money[key])]).toEqual([key, sorted(await each(table, trip))])
      expect(money.settlement).toEqual(
        (await rows<{ j: unknown }>(db, 'select to_jsonb(s) as j from trip_settlement($1) s', [trip])).map((r) => r.j),
      )
      expect(Object.keys(page!).sort()).toEqual([...PAGE.map(([k]) => k), 'trip', 'budget', 'mails'].sort())
    }
    await actAs(db, 'owner')
  })

  it('Your trips: the same cards as before', async () => {
    if (who === 'anon') return
    await actAs(db, who)
    const now = await rows(db, 'select * from trip_cards()')
    expect(now).toEqual(await rows(db, 'select * from old_trip_cards()'))
    // More than a comparison of two empty lists.
    expect(now.length).toBeGreaterThan(0)
    await actAs(db, 'owner')
  })
})

it('in order: travellers and places by position', async () => {
  await actAs(db, people.owner)
  const { page } = await one<{ page: Record<string, { name: string }[]> }>(db, 'select trip_page($1) as page', [
    ids.trip,
  ])
  expect(page.travellers.map((t) => t.name)).toEqual(['Ana', 'Bea', 'Cleo', 'Dana'])
  expect(page.places.map((t) => t.name)).toEqual(['Lisbon', 'Porto'])
  await actAs(db, 'owner')
})

it('only new mail, latest first, and only for members (not the demo’s visitors)', async () => {
  await actAs(db, 'owner')
  for (const trip of [ids.trip, demo])
    await db.exec(`insert into public.trip_mails (trip_id, resend_id, subject, status, received_at) values
      ('${trip}', '${trip}a', 'older', 'new', now() - interval '1 hour'), ('${trip}', '${trip}b', 'newer', 'new', now()),
      ('${trip}', '${trip}c', 'seen', 'done', now())`)
  const mails = async (trip: string) => {
    const { page } = await one<{ page: { mails: { subject: string }[] } | null }>(db, 'select trip_page($1) as page', [
      trip,
    ])
    return page?.mails.map((m) => m.subject)
  }
  for (const [name, who] of Object.entries(people)) {
    await actAs(db, who)
    const member = name === 'owner' || name === 'friend'
    expect([name, await mails(ids.trip)]).toEqual([name, member ? ['newer', 'older'] : undefined])
    // The demo's creator is a member of it; nobody else is.
    const demoMember =
      who !== 'anon' &&
      (await rows(db, 'select 1 from trip_members where trip_id = $1 and user_id = auth.uid()', [demo])).length
    expect([name, await mails(demo)]).toEqual([name, demoMember ? ['newer', 'older'] : []])
    await actAs(db, 'owner')
  }
})

it('a visitor has no list of trips', async () => {
  await actAs(db, 'anon')
  await expect(db.query('select * from trip_cards()')).rejects.toThrow()
  await actAs(db, 'owner')
})
