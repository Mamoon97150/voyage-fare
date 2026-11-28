import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { CityValue } from '../lib/places'
import { CityField } from './CityField'

// Google Maps as the second search (17 Nov 2026).
// No Supabase settings on GitHub: the screen only needs the search.
vi.mock('../lib/supabase', () => ({ supabase: {} }))
vi.mock('../lib/googlePlaces', () => ({
  googleAvailable: () => Promise.resolve(true),
  newSession: () => 'session-1',
  googleSuggest: vi.fn(() =>
    Promise.resolve([
      {
        name: 'Casa Lola Cartagena',
        detail: 'Getsemaní, Cartagena',
        country: null,
        latitude: NaN,
        longitude: NaN,
        googleId: 'ChIJcasalola',
      },
    ]),
  ),
  googlePick: vi.fn(() => Promise.resolve({ placeId: 'ChIJcasalola', latitude: 10.42, longitude: -75.55 })),
}))

function Where({ onValue }: { onValue: (v: CityValue) => void }) {
  const [value, setValue] = useState<CityValue>({ name: '', country: null, latitude: null, longitude: null })
  return (
    <CityField
      id="where"
      label="Where"
      value={value}
      onChange={(v) => {
        setValue(v)
        onValue(v)
      }}
      search={() => Promise.resolve([])}
      known={() => undefined}
      google={{ near: { latitude: 10.4, longitude: -75.5 } }}
    />
  )
}

describe('the Where field', () => {
  it('free search empty → Google Maps results, credited; picking keeps your words and pins it', async () => {
    const seen: CityValue[] = []
    render(<Where onValue={(v) => seen.push(v)} />)
    await act(async () => {
      await Promise.resolve()
    })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'casa lola' } })
    expect(await screen.findByRole('option', { name: /Casa Lola Cartagena/ })).toBeInTheDocument()
    expect(screen.getByText('Google Maps')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('option', { name: /Casa Lola Cartagena/ }))
    await vi.waitFor(() =>
      expect(seen.at(-1)).toMatchObject({ name: 'casa lola', latitude: 10.42, googleId: 'ChIJcasalola' }),
    )
  })
})
