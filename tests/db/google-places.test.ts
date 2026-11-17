// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { ids, seedTrip } from './fixture'
import { createDb, one } from './helpers'

// Google Maps positions (17 Nov): the place ID is kept, the position at most 30 days.
let db: PGlite
beforeEach(async () => {
  db = await createDb()
  await seedTrip(db)
})

const row = (id: string) =>
  one<{ latitude: number | null; located_at: string | null; google_place_id: string | null }>(
    db,
    'select latitude, located_at, google_place_id from items where id = $1',
    [id],
  )

describe('a position from Google Maps', () => {
  it('is dated when it comes from Google, not otherwise', async () => {
    await db.query('update items set latitude = 6.2, longitude = -75.5 where id = $1', [ids.surf])
    expect((await row(ids.surf)).located_at).toBeNull()
    await db.query(`update items set google_place_id = 'ChIJabc123xyz', latitude = 6.21 where id = $1`, [ids.surf])
    expect((await row(ids.surf)).located_at).not.toBeNull()
    await db.query('update items set google_place_id = null where id = $1', [ids.surf])
    expect((await row(ids.surf)).located_at).toBeNull()
  })

  it('older than 30 days: the position goes, the place ID stays (to be fetched again)', async () => {
    await db.query(
      `update items set google_place_id = 'ChIJabc123xyz', latitude = 6.2, longitude = -75.5 where id = $1`,
      [ids.surf],
    )
    await db.query(`update items set located_at = now() - interval '31 days' where id = $1`, [ids.surf])
    await db.query('select private.drop_stale_google_positions()')
    const r = await row(ids.surf)
    expect(r.latitude).toBeNull()
    expect(r.google_place_id).toBe('ChIJabc123xyz')
  })
})
