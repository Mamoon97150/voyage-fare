import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cartagena, data, detail, open } from '../test/app'

vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
vi.mock('../lib/trips', async () => (await import('../test/fakes')).tripsModule)

// On a computer, one panel on the right at a time (Djamina, 29 Nov).
const line = (id: string, name: string) => ({
  id, trip_id: 't1', place_id: 'p1', kind: 'restaurant', name, category: 'food', status: 'booked',
  day_number: 1, end_day_number: null, position: 1, package_id: null,
}) // prettier-ignore

let wide = true
beforeEach(() => {
  wide = true
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide, media: query, addEventListener: () => {}, removeEventListener: () => {},
  })) // prettier-ignore
  data.getTrip.mockResolvedValue(
    detail({ places: [cartagena], items: [line('a', 'Precompro'), line('b', 'La Cevichería')] }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const openLine = async (name: string) =>
  fireEvent.click((await screen.findAllByRole('button', { name: `Change ${name}` }))[0])
const lines = () => document.querySelectorAll('.line-sheet').length
const add = () =>
  act(async () => {
    fireEvent.click([...document.querySelectorAll<HTMLElement>('.place__add')].find((b) => /Add to/.test(b.textContent ?? ''))!) // prettier-ignore
  })

describe('the panel on the right', () => {
  it('adding to the place closes the line that was open, and it stays closed', async () => {
    open('/trips/t1')
    await openLine('Precompro')
    expect(lines()).toBe(1)
    await add()
    expect(lines()).toBe(0)
    expect(document.querySelector('.add-item')).not.toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    expect(lines()).toBe(0)
  })

  it('opening another line closes the first one', async () => {
    open('/trips/t1')
    await openLine('Precompro')
    await openLine('La Cevichería')
    expect(lines()).toBe(1)
  })

  it('opening a line closes the form to add', async () => {
    open('/trips/t1')
    await screen.findAllByRole('button', { name: 'Change Precompro' })
    await add()
    await openLine('Precompro')
    expect(document.querySelector('.add-item')).toBeNull()
    expect(lines()).toBe(1)
  })
})
