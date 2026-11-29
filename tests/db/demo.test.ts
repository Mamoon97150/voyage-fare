import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { demoFr, DEMO_AS_IT_IS } from '../../src/lang/demoFr'
import { createDb, rows, actAs, num } from './helpers'

const SQL = readFileSync(join(import.meta.dirname, '../../supabase/demo/make_demo.sql'), 'utf8')

describe('the demo trip', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb()
    await db.exec(SQL)
    await db.exec(SQL) // again: it replaces the old one
    await actAs(db, 'anon')
  }, 60_000)

  it('is there once, and a visitor can read it', async () => {
    expect(await rows(db, 'select name from trips')).toEqual([{ name: 'Colombia & Panama' }])
    expect(await rows(db, 'select name from travellers order by position')).toEqual(
      ['Ana', 'Bea', 'Cleo', 'Eva'].map((name) => ({ name })),
    )
  })

  it('is being planned: something of every state, no package', async () => {
    const kinds = (await rows<{ kind: string }>(db, 'select distinct kind from items')).map((r) => r.kind)
    expect(kinds).not.toContain('package')
    const states = (await rows<{ status: string }>(db, 'select distinct status from items')).map((r) => r.status)
    expect(states.sort()).toEqual(['booked', 'chosen', 'idea', 'paid'])
    const left = await rows<{ left_to_pay: string }>(db, 'select left_to_pay from v_item_left where due_on is not null')
    expect(left.map((r) => num(r.left_to_pay))).toEqual([280])
  })

  it('keeps every idea in its moment, and one line per meal', async () => {
    const [m] = await rows<{ n: number }>(db, 'select count(*)::int as n from items where moment_id is not null')
    expect(m.n).toBe(SQL.match(/"moment":/g)!.length)
    expect(await rows(db, `select 1 from items where moment_id is null and meal is not null`)).toEqual([])
  })

  it('adds up: the shares are the trip’s total', async () => {
    const shares = await rows<{ share_current: string }>(db, 'select share_current from v_traveller_shares')
    const [b] = await rows<Record<string, string>>(db, 'select * from v_trip_budget')
    const sum = shares.reduce((s, r) => s + Number(r.share_current), 0)
    expect(Math.abs(sum - Number(b.current_total))).toBeLessThan(0.05)
  })

  it('says everything in French, names of places aside', async () => {
    const texts = await rows<{ t: string }>(
      db,
      `select name as t from trips union select home_city from trips union select name from places
       union select country from places union select name from items union select name from options
       union select name from moments union select name from rooms union select label from daily_estimates
       union select food_kind from items union select details->>'location' from options union select details->>'type' from options
       union select from_name from item_legs union select to_name from item_legs union select via from item_legs
       union select duration from items`,
    )
    const said = texts.map((r) => r.t).filter(Boolean)
    expect(said.filter((t) => !Object.hasOwn(demoFr, t) && !DEMO_AS_IT_IS.includes(t))).toEqual([])
    // Nothing left over from an older demo.
    expect([...Object.keys(demoFr), ...DEMO_AS_IT_IS].filter((t) => !said.includes(t))).toEqual([])
  })
})
