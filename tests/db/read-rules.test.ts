// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { ids, seedTrip } from './fixture'
import { actAs, createDb, rows } from './helpers'

// The read rules ask once per read which trips you may see (29 Nov). They must let through exactly
// the rows the old, row-by-row question let through.
let db: PGlite
const demoTrip = '10000000-0000-0000-0000-0000000000d1'
const strangerTrip = '10000000-0000-0000-0000-0000000000d2'
const member = { user: ids.owner }
const other = { user: ids.stranger }

const DEMO_OR_MEMBER = 'private.can_read_trip(trip_id)'
const MEMBER = 'private.is_trip_member(trip_id)'
const readable = [
  'travellers', 'places', 'items', 'options', 'rooms', 'room_occupants', 'item_split_travellers',
  'day_split_travellers', 'daily_estimates', 'daily_estimate_travellers', 'repayments', 'item_legs',
  'payments', 'item_files', 'pay_groups', 'moments',
] // prettier-ignore

beforeAll(async () => {
  db = await createDb()
  await seedTrip(db)
  await db.exec(`
    insert into public.trips (id, name, currency, is_demo, created_by) values
      ('${demoTrip}', 'Demo', 'EUR', true, '${ids.owner}'),
      ('${strangerTrip}', 'Theirs', 'EUR', false, '${ids.stranger}');
    insert into public.travellers (trip_id, name) values ('${demoTrip}', 'Eva'), ('${demoTrip}', 'Gil'),
      ('${strangerTrip}', 'Zoe'), ('${strangerTrip}', 'Max');
    insert into public.places (trip_id, name, nights) values ('${demoTrip}', 'Rome', 2), ('${strangerTrip}', 'Oslo', 1);
    insert into public.pay_groups (trip_id) values ('${ids.trip}'), ('${demoTrip}'), ('${strangerTrip}');
    -- Two real members each: a group of fewer than two is tidied away.
    update public.travellers t set pay_group_id = g.id from public.pay_groups g where g.trip_id = t.trip_id;
  `)
})

const all = (table: string) =>
  rows<{ j: string }>(db, `select to_jsonb(x)::text as j from public.${table} x order by 1`)

describe.each([
  ['the trip’s owner', member],
  ['someone else', other],
  ['a visitor', 'anon' as const],
])('%s', (_who, who) => {
  it.each([
    ...readable.map((t) => [t, DEMO_OR_MEMBER]),
    ['trip_members', MEMBER],
    ['trip_mails', MEMBER],
    ['invitations', MEMBER],
    ['trips', '(is_demo or created_by = auth.uid() or private.is_trip_member(id))'],
  ])('reads of %s exactly what the old rule allowed', async (table, rule) => {
    if (who === 'anon' && rule === MEMBER) {
      await actAs(db, who)
      const seen = await all(table).catch(() => [])
      await actAs(db, 'owner')
      expect(seen).toEqual([])
      return
    }
    // The old rule, asked by the database's owner with this person's identity (no rules in the way).
    await actAs(db, 'owner')
    await db.exec(`select set_config('request.jwt.claims', '${who === 'anon' ? '' : `{"sub":"${who.user}"}`}', false)`)
    const expected = await rows<{ j: string }>(
      db,
      `select to_jsonb(x)::text as j from public.${table} x where ${rule} order by 1`,
    )
    await actAs(db, who)
    const seen = await all(table)
    await actAs(db, 'owner')
    expect(seen).toEqual(expected)
  })
})

it('no read rule asks its question row by row', async () => {
  const slow = await rows(
    db,
    `select tablename, policyname from pg_policies
     where schemaname = 'public' and cmd in ('SELECT', 'ALL') and tablename <> 'feedback'
       and qual ~ 'can_read_trip|is_trip_member'`,
  )
  expect(slow).toEqual([])
})

it('writing in someone else’s trip is still refused', async () => {
  await actAs(db, other)
  await expect(db.exec(`insert into pay_groups (trip_id) values ('${ids.trip}')`)).rejects.toThrow()
  await expect(db.exec(`insert into pay_groups (trip_id) values ('${demoTrip}')`)).rejects.toThrow()
  await db.exec('delete from pay_groups')
  await actAs(db, 'owner')
  expect(await rows(db, 'select trip_id from pay_groups order by 1')).toEqual([
    { trip_id: ids.trip },
    { trip_id: demoTrip },
  ])
})
