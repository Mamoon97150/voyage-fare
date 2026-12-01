import { beforeEach, expect, it, vi } from 'vitest'

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }))
vi.mock('../supabase', () => ({ supabase: { rpc, from } }))
const { getTrip } = await import('./tripDetail')
const { getMoney } = await import('./money')

// A table's answer, whatever is asked of it.
const answer = (data: unknown) => {
  const q: Record<string, unknown> = { then: (ok: (r: unknown) => void) => ok({ data, error: null }) }
  for (const m of ['select', 'eq', 'order', 'maybeSingle']) q[m] = () => q
  return q
}
beforeEach(() => {
  rpc.mockReset()
  from.mockReset()
  from.mockImplementation((t: string) => answer(t === 'trips' ? { id: 't1' } : []))
})

it('one read for the trip, one for its money', async () => {
  rpc.mockResolvedValue({ data: { trip: { id: 't1' } }, error: null })
  expect((await getTrip('t1'))?.trip.id).toBe('t1')
  await getMoney('t1')
  expect(rpc.mock.calls.map((c) => c[0])).toEqual(['trip_page', 'trip_money'])
  expect(from).not.toHaveBeenCalled()
})

it('not there, or not yours: null', async () => {
  rpc.mockResolvedValue({ data: null, error: null })
  expect(await getTrip('t1')).toBeNull()
})

it('the database doesn’t have it yet: the many reads, as before', async () => {
  rpc.mockImplementation(async (f: string) =>
    f === 'trip_settlement' ? { data: [], error: null } : { data: null, error: { code: 'PGRST202' } },
  )
  expect((await getTrip('t1'))?.trip.id).toBe('t1')
  expect(await getMoney('t1')).toMatchObject({ categories: [], settlement: [] })
  expect(from.mock.calls.length).toBeGreaterThan(20)
})

it('any other failure is a failure: never 23 more reads on a database that’s struggling', async () => {
  rpc.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout' } })
  await expect(getTrip('t1')).rejects.toMatchObject({ code: '57014' })
  expect(from).not.toHaveBeenCalled()
})
