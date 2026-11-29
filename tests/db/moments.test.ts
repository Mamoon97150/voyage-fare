// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { ids, seedTrip } from './fixture'
import { actAs, createDb, num, one, rows } from './helpers'

// Mockup days-v7 (28 Nov): a moment to fill (pick several), a meal (pick one).
let db: PGlite
beforeEach(async () => {
  db = await createDb()
  await seedTrip(db)
  await db.exec(
    `insert into trip_members (trip_id, user_id, role) values ('${ids.trip}', '${ids.owner}', 'owner') on conflict do nothing`,
  )
  await actAs(db, { user: ids.owner })
})

const id = async (sql: string, params: unknown[]) => (await one<{ id: string }>(db, sql, params)).id
const moment = (name: string, day = 4) => id(`select add_moment($1, $2, 'fill', $3) as id`, [ids.porto, day, name])
const meal = (m: string, day = 4) => id(`select add_moment($1, $2, 'meal', null, $3) as id`, [ids.porto, day, m])
const add = (m: string, name: string, kind: string, amount: number | null = null, pick = false) =>
  id('select add_to_moment($1, $2, $3, $4, $5) as id', [m, name, kind, amount, pick])
const pick = (item: string, on = true) => db.query('select pick_in_moment($1, $2)', [item, on])
const item = (i: string) =>
  one<{
    status: string
    day_number: number | null
    meal: string | null
    moment_id: string | null
    place_id: string
  }>(db, 'select * from items where id = $1', [i])
const total = async () =>
  num((await one(db, 'select current_total from v_trip_budget where trip_id = $1', [ids.trip])).current_total) as number
const missing = async () =>
  num((await one(db, 'select missing_amount_count as n from v_trip_budget where trip_id = $1', [ids.trip])).n)

describe('a moment to fill', () => {
  it('ideas don’t count; several picked add up; unpicked, they stop counting and stay there', async () => {
    const [before, gaps] = [await total(), await missing()]
    const m = await moment('Morning in Porto')
    const fort = await add(m, 'Fort', 'activity', 10)
    const walls = await add(m, 'Walls', 'activity', 5)
    const free = await add(m, 'Walk', 'activity')
    expect(await total()).toBe(before)
    for (const i of [fort, walls, free]) await pick(i)
    expect(await total()).toBe(before + 15)
    expect(await item(fort)).toMatchObject({ day_number: 4, status: 'chosen', moment_id: m })
    await pick(fort, false)
    expect(await total()).toBe(before + 5)
    expect(await item(fort)).toMatchObject({ day_number: null, status: 'idea', moment_id: m })
    expect(await missing()).toBe(gaps)
  })

  it('picked straight away; a name is needed', async () => {
    const m = await moment('Morning')
    expect(await item(await add(m, 'Fort', 'activity', 10, true))).toMatchObject({ day_number: 4, moment_id: m })
    await expect(moment('  ')).rejects.toThrow('Give it a name.')
  })

  it('several providers: unpicked then picked again, the one chosen comes back', async () => {
    const m = await moment('Morning')
    const a = await add(m, 'Palenque', 'activity')
    await db.query(
      `insert into options (trip_id, item_id, name, amount, currency) values ($1, $2, 'A', 45, 'EUR'), ($1, $2, 'B', 38, 'EUR')`,
      [ids.trip, a],
    )
    const chosen = () => rows(db, 'select name from options where item_id = $1 and is_chosen', [a])
    await pick(a)
    expect(await chosen()).toEqual([])
    await db.query(`update options set is_chosen = true where item_id = $1 and name = 'B'`, [a])
    await pick(a, false)
    expect(await chosen()).toEqual([])
    await pick(a, false)
    await pick(a)
    expect(await chosen()).toEqual([{ name: 'B' }])
  })

  it('booked or with payments: not unpicked by accident', async () => {
    const m = await moment('Morning')
    const fort = await add(m, 'Fort', 'activity', 10, true)
    await db.query(`update items set status = 'booked' where id = $1`, [fort])
    await expect(pick(fort, false)).rejects.toThrow('Fort is booked')
    await expect(db.query('select put_in_moment($1, null)', [fort])).rejects.toThrow('Fort is booked')
    expect(await item(fort)).toMatchObject({ day_number: 4, status: 'booked', moment_id: m })
    await pick(fort, true)
    expect((await item(fort)).status).toBe('booked')
  })

  it('with payments, or in a package: not unpicked either', async () => {
    const m = await moment('Morning')
    const paid = await add(m, 'Fort', 'activity', 10, true)
    await db.query(
      `insert into payments (trip_id, item_id, amount, currency, paid_by, paid_on) values ($1, $2, 5, 'EUR', $3, '2026-09-01')`,
      [ids.trip, paid, ids.ana],
    )
    await expect(pick(paid, false)).rejects.toThrow(/Fort (has payments|is booked)/)
    const covered = await add(m, 'Walls', 'activity', 5, true)
    const pack = await id(
      `insert into items (trip_id, kind, category, name) values ($1, 'package', 'buffer', 'Pack') returning id`,
      [ids.trip],
    )
    await db.query('update items set package_id = $1 where id = $2', [pack, covered])
    await expect(pick(covered, false)).rejects.toThrow('Walls is in a package')
  })
})

describe('a meal', () => {
  it('one place: picking another takes the first off, in the budget too', async () => {
    const before = await total()
    const m = await meal('lunch')
    const a = await add(m, 'La Cevichería', 'restaurant', 40, true)
    const b = await add(m, 'Carmen', 'restaurant', 70)
    expect(await item(a)).toMatchObject({ day_number: 4, meal: 'lunch' })
    await pick(b)
    expect(await item(a)).toMatchObject({ day_number: null, meal: null, moment_id: m })
    expect(await item(b)).toMatchObject({ day_number: 4, meal: 'lunch', moment_id: m })
    expect(await total()).toBe(before + 70)
  })

  it('the booked one stays picked, and nothing changes', async () => {
    const m = await meal('lunch')
    const a = await add(m, 'La Cevichería', 'restaurant', 40, true)
    const b = await add(m, 'Carmen', 'restaurant', 70)
    await db.query(`update items set status = 'booked' where id = $1`, [a])
    await expect(pick(b)).rejects.toThrow('La Cevichería is booked')
    expect(await item(a)).toMatchObject({ day_number: 4 })
    expect(await item(b)).toMatchObject({ day_number: null })
  })

  it('asked twice, the same lunch; the same restaurant can be in two meals', async () => {
    const lunch = await meal('lunch')
    expect(await meal('lunch')).toBe(lunch)
    const dinner = await meal('dinner', 5)
    const a = await add(lunch, 'Carmen', 'restaurant', 40, true)
    const b = await add(dinner, 'Carmen', 'restaurant', 60, true)
    expect(await item(a)).toMatchObject({ day_number: 4, meal: 'lunch' })
    expect(await item(b)).toMatchObject({ day_number: 5, meal: 'dinner' })
  })

  it('a second one put on that day from its form leaves the meal, nobody is lost', async () => {
    const m = await meal('lunch')
    const a = await add(m, 'A', 'restaurant', 40, true)
    const b = await add(m, 'B', 'restaurant', 40)
    await db.query('select set_restaurant_day($1, 4, $2)', [b, 'lunch'])
    expect(await item(a)).toMatchObject({ day_number: 4, moment_id: m })
    expect(await item(b)).toMatchObject({ day_number: 4, moment_id: null })
  })
})

describe('moving things', () => {
  it('from No day yet into a moment, another moment, and back', async () => {
    const [m1, m2] = [await moment('Morning'), await moment('Evening', 5)]
    const i = await id(`select add_to_try($1, 'Islands', null, null, 30, 'activity') as id`, [ids.porto])
    await db.query('select put_in_moment($1, $2)', [i, m1])
    expect(await item(i)).toMatchObject({ moment_id: m1, day_number: null })
    await db.query('select put_in_moment($1, $2, true)', [i, m2])
    expect(await item(i)).toMatchObject({ moment_id: m2, day_number: 5 })
    await db.query('select put_in_moment($1, null)', [i])
    expect(await item(i)).toMatchObject({ moment_id: null, day_number: null, status: 'idea' })
  })

  it('a moment moved to another day or place takes everything along', async () => {
    const m = await moment('Morning')
    const a = await add(m, 'Fort', 'activity', 10, true)
    const b = await add(m, 'Walls', 'activity', 5)
    await db.query('update moments set day_number = 1, place_id = $2 where id = $1', [m, ids.lisbon])
    expect(await item(a)).toMatchObject({ day_number: 1, place_id: ids.lisbon, moment_id: m })
    expect(await item(b)).toMatchObject({ day_number: null, place_id: ids.lisbon, moment_id: m })
  })

  it('a line moved to another day from its form leaves the moment', async () => {
    const m = await moment('Morning')
    const a = await add(m, 'Fort', 'activity', 10, true)
    await db.query('update items set day_number = 5 where id = $1', [a])
    expect(await item(a)).toMatchObject({ day_number: 5, moment_id: null })
  })

  it('a deleted moment keeps its lines: picked on the day, ideas in No day yet', async () => {
    const m = await moment('Morning')
    const a = await add(m, 'Fort', 'activity', 10, true)
    const b = await add(m, 'Walls', 'activity', 5)
    await db.query('delete from moments where id = $1', [m])
    expect(await item(a)).toMatchObject({ day_number: 4, moment_id: null })
    expect(await item(b)).toMatchObject({ day_number: null, moment_id: null })
  })

  it('only activities and restaurants', async () => {
    await expect(db.query('select put_in_moment($1, $2)', [ids.hotel, await moment('Morning')])).rejects.toThrow(
      'activities and restaurants',
    )
  })
})

describe('around it', () => {
  it('a line with no option keeps itself when another is added, once', async () => {
    const before = await total()
    const i = await id(
      `insert into items (trip_id, place_id, kind, category, name, day_number) values ($1, $2, 'restaurant', 'food', 'La Cevichería', 4) returning id`,
      [ids.trip, ids.porto],
    )
    await db.query('select keep_line_as_option($1)', [i])
    await db.query('select keep_line_as_option($1)', [i])
    expect(await rows(db, 'select name, is_chosen from options where item_id = $1', [i])).toEqual([
      { name: 'La Cevichería', is_chosen: true },
    ])
    expect(await total()).toBe(before)
  })

  it('a duplicated trip keeps moments, what’s picked, and Google’s ID and date', async () => {
    const m = await moment('Morning')
    const a = await add(m, 'Fort', 'activity', 10, true)
    await add(m, 'Walls', 'activity', 5)
    await db.query(`update items set google_place_id = 'ChIJabc', latitude = 1, longitude = 2 where id = $1`, [a])
    await db.query(`update items set located_at = now() - interval '20 days' where id = $1`, [a])
    const copy = await id(`select duplicate_trip($1, 'Again') as id`, [ids.trip])
    const [m2] = await rows<{ id: string; name: string }>(db, 'select * from moments where trip_id = $1', [copy])
    expect(m2).toMatchObject({ name: 'Morning' })
    expect(m2.id).not.toBe(m)
    const lines = await rows(
      db,
      `select name, day_number, google_place_id, located_at < now() - interval '19 days' as old from items where moment_id = $1 order by name`,
      [m2.id],
    )
    expect(lines).toEqual([
      { name: 'Fort', day_number: 4, google_place_id: 'ChIJabc', old: true },
      { name: 'Walls', day_number: null, google_place_id: null, old: null },
    ])
  })

  it('the share link shows the moments', async () => {
    await moment('Morning')
    const [{ t }] = await rows<{ t: string }>(db, 'select to_jsonb(share_link($1)) as t', [ids.trip])
    const token = typeof t === 'string' ? t : ((t as { token?: string }).token ?? '')
    const shared = await one<{ j: { moments: { name: string }[] } | null }>(db, 'select shared_trip($1) as j', [token])
    expect(shared.j?.moments.map((x) => x.name)).toEqual(['Morning'])
  })

  it('a stranger sees and changes nothing', async () => {
    const m = await moment('Morning')
    const a = await add(m, 'Fort', 'activity', 10, true)
    await actAs(db, { user: ids.stranger })
    expect(await rows(db, 'select * from moments')).toEqual([])
    await expect(moment('Mine')).rejects.toThrow()
    await expect(pick(a, false)).rejects.toThrow()
    await db.query(`update moments set name = 'x' where id = $1`, [m])
    await expect(
      db.query(`insert into moments (trip_id, place_id, day_number, kind, name) values ($1, $2, 1, 'fill', 'x')`, [
        ids.trip,
        ids.porto,
      ]),
    ).rejects.toThrow()
    await actAs(db, 'anon')
    await expect(pick(a, false)).rejects.toThrow()
    await actAs(db, { user: ids.owner })
    expect(await one(db, 'select name from moments where id = $1', [m])).toEqual({ name: 'Morning' })
  })

  it('the demo: everyone reads it, nobody else changes it', async () => {
    const m = await moment('Morning')
    const a = await add(m, 'Fort', 'activity', 10, true)
    await actAs(db, 'owner')
    await db.query('update trips set is_demo = true where id = $1', [ids.trip])
    await actAs(db, { user: ids.stranger })
    expect(await rows(db, 'select name from moments')).toEqual([{ name: 'Morning' }])
    await db.query(`update moments set name = 'x' where id = $1`, [m])
    await db.query('delete from moments where id = $1', [m])
    await pick(a, false).catch(() => {})
    await actAs(db, { user: ids.owner })
    expect(await one(db, 'select name from moments where id = $1', [m])).toEqual({ name: 'Morning' })
    expect(await item(a)).toMatchObject({ day_number: 4, status: 'chosen' })
  })
})
