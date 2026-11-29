import { expect, it, vi } from 'vitest'
import { inWords } from './demo'
import type { TripDetail } from './trips'

vi.mock('./supabase', () => ({ supabase: {} }))

it('puts the demo in other words, and leaves what it doesn’t know', () => {
  const d = {
    trip: { name: 'Colombia', home_city: null },
    places: [{ name: 'Bogotá', country: 'Colombia' }],
    items: [{ name: 'Dinner', food_kind: null }],
    options: [{ name: 'El Chato', details: { location: 'On the lake', looks: 4 } }],
    moments: [{ name: 'Dinner' }],
    rooms: [],
    legs: [{ from_name: 'Bogotá', to_name: 'Colombia', via: null }],
    dailyEstimates: [{ label: 'toString' }],
  } as unknown as TripDetail
  const fr = inWords(d, { Colombia: 'Colombie', Dinner: 'Dîner', 'On the lake': 'Sur le lac' })
  expect(fr).toMatchObject({
    trip: { name: 'Colombie', home_city: null },
    places: [{ name: 'Bogotá', country: 'Colombie' }],
    items: [{ name: 'Dîner', food_kind: null }],
    options: [{ name: 'El Chato', details: { location: 'Sur le lac', looks: 4 } }],
    moments: [{ name: 'Dîner' }],
    legs: [{ from_name: 'Bogotá', to_name: 'Colombie', via: null }],
    dailyEstimates: [{ label: 'toString' }],
  })
})
