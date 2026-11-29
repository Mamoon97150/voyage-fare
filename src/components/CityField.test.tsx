import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { CityValue } from '../lib/places'
import { CityField } from './CityField'
import type { PlaceSuggestion } from '../lib/places'
import { googlePick, googleSuggest } from '../lib/googlePlaces'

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

  async function pickOnGoogle(seen: CityValue[]) {
    render(<Where onValue={(v) => seen.push(v)} />)
    await act(async () => {
      await Promise.resolve()
    })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'casa' } })
    fireEvent.click(await screen.findByRole('option', { name: /Casa Lola Cartagena/ }))
  }

  it('after a Google pick: says which place, renaming keeps the pin, emptying drops it', async () => {
    const seen: CityValue[] = []
    await pickOnGoogle(seen)
    expect(await screen.findByText('Casa Lola Cartagena')).toBeInTheDocument()
    await vi.waitFor(() => expect(seen.at(-1)).toMatchObject({ latitude: 10.42 }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Our hotel' } })
    expect(seen.at(-1)).toMatchObject({ name: 'Our hotel', latitude: 10.42, googleId: 'ChIJcasalola' })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } })
    expect(seen.at(-1)).toMatchObject({ name: '', latitude: null, googleId: null })
    expect(screen.queryByText('Casa Lola Cartagena')).toBeNull()
  })

  it('words changed while the position comes are kept', async () => {
    let answer: (v: { placeId: string; latitude: number; longitude: number }) => void = () => {}
    vi.mocked(googlePick).mockImplementationOnce(() => new Promise((ok) => (answer = ok)))
    const seen: CityValue[] = []
    await pickOnGoogle(seen)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Our hotel' } })
    await act(async () => answer({ placeId: 'ChIJcasalola', latitude: 10.42, longitude: -75.55 }))
    expect(seen.at(-1)).toMatchObject({ name: 'Our hotel', latitude: 10.42, googleId: 'ChIJcasalola' })
  })

  it('"Look again" drops the pin, keeps the words and lists the places', async () => {
    const seen: CityValue[] = []
    await pickOnGoogle(seen)
    await vi.waitFor(() => expect(seen.at(-1)).toMatchObject({ latitude: 10.42 }))
    fireEvent.click(screen.getByRole('button', { name: /Look again/ }))
    expect(seen.at(-1)).toMatchObject({ name: 'casa', latitude: null, googleId: null })
    expect(await screen.findByRole('option', { name: /Casa Lola Cartagena/ })).toBeInTheDocument()
  })

  it('a free result takes the place of the typed words', async () => {
    const seen: CityValue[] = []
    function Free() {
      const [value, setValue] = useState<CityValue>({ name: '', country: null, latitude: null, longitude: null })
      const hit = { name: 'Hotel Boato', detail: 'Cartagena', country: null, latitude: 10.4, longitude: -75.5 }
      const change = (v: CityValue) => {
        setValue(v)
        seen.push(v)
      }
      return (
        <CityField
          id="f"
          label="Where"
          value={value}
          onChange={change}
          search={async () => [hit]}
          known={() => [hit]}
        />
      )
    }
    render(<Free />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'boa' } })
    fireEvent.click(await screen.findByRole('option', { name: /Hotel Boato/ }))
    expect(screen.getByRole('combobox')).toHaveValue('Hotel Boato')
  })

  it('a saved Google place renamed later keeps its pin', () => {
    const onChange = vi.fn()
    const saved = { name: 'casa', country: null, latitude: 10.42, longitude: -75.55, googleId: 'ChIJcasalola' }
    render(<CityField id="s" label="Where" value={saved} onChange={onChange} google={{ near: null }} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Our hotel' } })
    expect(onChange).toHaveBeenLastCalledWith({ ...saved, name: 'Our hotel' })
  })

  function Name({ found, onValue }: { found: PlaceSuggestion[]; onValue: (v: CityValue) => void }) {
    const [value, setValue] = useState<CityValue>({ name: '', country: null, latitude: null, longitude: null })
    const [google] = useState({ near: null })
    const change = (v: CityValue) => {
      setValue(v)
      onValue(v)
    }
    const search = () => Promise.resolve(found)
    return (
      <CityField
        id="n"
        label="Name"
        value={value}
        onChange={change}
        naming
        search={search}
        known={() => found}
        google={google}
      />
    )
  }
  const boato = { name: 'Hotel Boato', detail: 'Cartagena', country: null, latitude: 10.4, longitude: -75.5 }

  it('as a name: renaming keeps a free result’s pin, "Look again" drops it and lists again', async () => {
    const seen: CityValue[] = []
    render(<Name found={[boato]} onValue={(v) => seen.push(v)} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'boa' } })
    fireEvent.click(await screen.findByRole('option', { name: /Hotel Boato/ }))
    expect(await screen.findByRole('status')).toHaveTextContent('Pinned: Hotel Boato · Cartagena')
    expect(screen.queryByText('Google Maps')).toBeNull()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Our hotel' } })
    expect(seen.at(-1)).toMatchObject({ name: 'Our hotel', latitude: 10.4 })
    fireEvent.click(screen.getByRole('button', { name: /Look again/ }))
    expect(seen.at(-1)).toMatchObject({ name: 'Our hotel', latitude: null })
    expect(await screen.findByRole('option', { name: /Hotel Boato/ })).toBeInTheDocument()
  })

  it('as a name: words that aren’t a place never ask Google by themselves', async () => {
    vi.mocked(googleSuggest).mockClear()
    const seen: CityValue[] = []
    render(<Name found={[]} onValue={(v) => seen.push(v)} />)
    await act(async () => {
      await Promise.resolve()
    })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Dinner with Danielle' } })
    const ask = await screen.findByRole('button', { name: /Is it a place/ })
    expect(googleSuggest).not.toHaveBeenCalled()
    expect(seen.at(-1)).toMatchObject({ name: 'Dinner with Danielle', latitude: null })
    fireEvent.click(ask)
    expect(await screen.findByRole('option', { name: /Casa Lola/ })).toBeInTheDocument()
  })
})
