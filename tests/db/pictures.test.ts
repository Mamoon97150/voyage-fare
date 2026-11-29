// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { ids, seedTrip } from './fixture'
import { actAs, createDb, one, rows } from './helpers'

// A picture for each trip (29 Nov): a name, or nothing (the app picks it).
let db: PGlite
beforeAll(async () => {
  db = await createDb()
  await seedTrip(db)
})
afterEach(() => actAs(db, 'owner'))

it('nothing by default; a member picks one, and goes back; Your trips say it, with the countries', async () => {
  await actAs(db, { user: ids.owner })
  const card = () =>
    one<{ picture: string | null; places: { country: string | null }[] }>(
      db,
      'select picture, places from trip_cards()',
    )
  expect((await card()).picture).toBeNull()
  expect((await card()).places.every((p) => 'country' in p)).toBe(true)
  await db.query('update trips set picture = $1 where id = $2', ['celebration', ids.trip])
  expect((await card()).picture).toBe('celebration')
  await db.query('update trips set picture = null where id = $1', [ids.trip])
  expect((await card()).picture).toBeNull()
})

it('only a name: no address, no markup, nothing long', async () => {
  for (const bad of ['https://x.y/z.png', '../secret', '<img>', 'A', 'a'.repeat(40), ''])
    await expect(db.query('update trips set picture = $1 where id = $2', [bad, ids.trip])).rejects.toThrow()
})

it('someone else can’t change it, and a visitor can’t list trips', async () => {
  await actAs(db, { user: ids.stranger })
  await db.query(`update trips set picture = 'rio' where id = $1`, [ids.trip])
  await actAs(db, 'owner')
  expect(await rows(db, 'select picture from trips where id = $1', [ids.trip])).toEqual([{ picture: null }])
  await actAs(db, 'anon')
  await expect(rows(db, 'select * from trip_cards()')).rejects.toThrow()
})
