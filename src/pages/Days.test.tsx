import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { cartagena, click, data, detail, open, type } from '../test/app'
import { groupPlaceItems } from '../lib/tripView'
import { inFoodBudget, isToTry } from '../lib/toTry'
import { momentsOn } from '../lib/moments'

vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
vi.mock('../lib/trips', async () => (await import('../test/fakes')).tripsModule)
vi.mock('../lib/googlePlaces', () => ({
  googleAvailable: () => Promise.resolve(false),
  newSession: () => 's',
  googleSuggest: vi.fn(),
  googlePick: vi.fn(),
}))
vi.mock('../lib/places', async (original) => ({
  ...(await original<typeof import('../lib/places')>()),
  rememberedSpots: (q: string) =>
    q === 'Castillo'
      ? [{ name: 'Castillo San Felipe', detail: 'Cartagena', country: null, latitude: 10.4, longitude: -75.5 }]
      : [],
}))

// Mockup days-v7 (28 Nov): the trip page shows what's picked, under its moment.
const moment = (id: string, name: string, over = {}) => ({
  id,
  trip_id: 't1',
  place_id: 'p1',
  day_number: 2,
  kind: 'fill',
  meal: null,
  name,
  position: 1,
  ...over,
})
const line = (id: string, name: string, over = {}) => ({
  id,
  place_id: 'p1',
  kind: 'activity',
  name,
  status: 'idea',
  day_number: 2,
  end_day_number: null,
  moment_id: null,
  ...over,
})
const day2 = (over = {}) =>
  detail({
    places: [cartagena],
    moments: [
      moment('eve', 'Evening in Cartagena'),
      moment('lun', 'Lunch', { kind: 'meal', meal: 'lunch', position: 2 }),
      moment('mor', 'Morning in Cartagena', { position: 3 }),
    ],
    items: [
      line('fort', 'Castillo', { moment_id: 'mor' }),
      line('pal', 'Palacio', { moment_id: 'mor', day_number: null }),
      line('salsa', 'Salsa', { moment_id: 'eve', day_number: null }),
      line('cev', 'La Cevichería', { kind: 'restaurant', moment_id: 'lun', meal: 'lunch' }),
      line('alone', 'Museum'),
    ],
    ...over,
  })
const onTrip = async (d = day2()) => {
  data.getTrip.mockResolvedValue(d)
  open('/trips/t1')
  return screen.findByRole('button', { name: 'What we do on day 2' })
}

describe('a day on the trip page', () => {
  it('what’s picked, under its moment, in the order of the day; ideas wait in Compare', async () => {
    await onTrip()
    const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names.filter((n) => /Cartagena$|Lunch/.test(n ?? ''))).toEqual([
      'Morning in Cartagena',
      'Lunch',
      'Evening in Cartagena',
    ])
    const morning = within(screen.getByRole('region', { name: 'Morning in Cartagena' }))
    expect(morning.getByRole('button', { name: 'Change Castillo' })).toBeInTheDocument()
    expect(morning.getByRole('link', { name: /1 more idea/ })).toHaveAttribute(
      'href',
      expect.stringContaining('page=p1'),
    )
    const evening = within(screen.getByRole('region', { name: 'Evening in Cartagena' }))
    expect(evening.getByText('nothing picked yet')).toBeInTheDocument()
    expect(evening.getByRole('link')).toHaveTextContent('see 1 idea')
    // One activity alone: a plain line, once, outside the moments. Ideas aren't on the page.
    expect(screen.getAllByRole('button', { name: 'Change Museum' })).toHaveLength(1)
    expect(screen.queryByText('Palacio')).toBeNull()
    expect(screen.queryByText('no day yet')).toBeNull()
  })

  it('a database without moments: the trip opens as before, with the full form', async () => {
    data.getTrip.mockResolvedValue(detail({ places: [cartagena], items: [line('alone', 'Museum')] }))
    open('/trips/t1')
    fireEvent.click(await screen.findByRole('button', { name: 'What we do on day 2' }))
    expect(screen.getByLabelText('Price')).toBeInTheDocument()
  })

  it('rename it, move it to another day; a second lunch that day is refused', async () => {
    const d = day2({
      moments: [
        moment('mor', 'Morning in Cartagena'),
        moment('lun', 'Lunch', { kind: 'meal', meal: 'lunch' }),
        moment('lun3', 'Lunch', { kind: 'meal', meal: 'lunch', day_number: 3 }),
      ],
    })
    await onTrip(d)
    click('Change Morning in Cartagena')
    type('Name', 'Old town')
    type('Day', '3')
    click('Save')
    await waitFor(() => expect(data.updateMoment).toHaveBeenCalledWith('mor', { name: 'Old town', day_number: 3 }))
    const lunch = screen.getAllByRole('button', { name: 'Change Lunch' })[0]
    fireEvent.click(lunch)
    type('Day', '3')
    click('Save')
    expect(await screen.findByText('There’s already a lunch that day.')).toBeInTheDocument()
    expect(data.updateMoment).toHaveBeenCalledTimes(1)
  })

  it('delete asks, and says where things go', async () => {
    await onTrip()
    click('Change Evening in Cartagena')
    click('Delete')
    expect(screen.getByText(/What’s picked stays on its day/)).toBeInTheDocument()
    click('Yes, delete Evening in Cartagena')
    await waitFor(() => expect(data.deleteMoment).toHaveBeenCalledWith('eve'))
  })

  it('the demo: no Edit, moments still there', async () => {
    const d = day2()
    data.getTrip.mockResolvedValue({ ...d, trip: { ...d.trip, is_demo: true } })
    open('/trips/t1')
    expect(await screen.findByRole('region', { name: 'Morning in Cartagena' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change Morning in Cartagena' })).toBeNull()
  })
})

describe('What we do', () => {
  it('your own words: asks once, a moment to fill', async () => {
    fireEvent.click(await onTrip())
    type('A place, or your own words', 'Night out')
    click('Add to Day 2')
    expect(await screen.findByText('Is it a moment to fill, or one thing to do?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /A moment to fill/ }))
    click('Add the moment')
    await waitFor(() => expect(data.addMoment).toHaveBeenCalledWith({ placeId: 'p1', day: 2, name: 'Night out' }))
    expect(data.addItem).not.toHaveBeenCalled()
  })

  it('one thing, in a moment: picked there', async () => {
    data.addToMoment.mockResolvedValue('new')
    fireEvent.click(await onTrip())
    type('A place, or your own words', 'Walk')
    fireEvent.click(screen.getByRole('radio', { name: /One thing to do/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Morning in Cartagena' }))
    click('Add to Day 2')
    await waitFor(() =>
      expect(data.addToMoment).toHaveBeenCalledWith({
        momentId: 'mor',
        kind: 'activity',
        name: 'Walk',
        amount: null,
        pick: true,
      }),
    )
    expect(data.setItemPlace).not.toHaveBeenCalled()
  })

  it('a place from the list: no question, on the day, pinned', async () => {
    data.addItem.mockResolvedValue('new')
    fireEvent.click(await onTrip())
    type('A place, or your own words', 'Castillo')
    fireEvent.click(await screen.findByRole('option', { name: /Castillo San Felipe/ }))
    expect(screen.queryByRole('radiogroup', { name: 'What is it?' })).toBeNull()
    click('Add to Day 2')
    await waitFor(() =>
      expect(data.addItem).toHaveBeenCalledWith(expect.objectContaining({ name: 'Castillo San Felipe', dayNumber: 2 })),
    )
    expect(data.setItemPlace).toHaveBeenCalledWith('new', expect.objectContaining({ latitude: 10.4 }))
  })

  it('Price, time and more: the full form, the name kept', async () => {
    fireEvent.click(await onTrip())
    type('A place, or your own words', 'Walk')
    click('Price, time and more')
    expect(screen.getByLabelText('Name')).toHaveValue('Walk')
    expect(screen.getByLabelText('Price')).toBeInTheDocument()
  })
})

describe('Where we eat', () => {
  const eat = async () => {
    await onTrip()
    click('Where we eat on day 2')
  }
  it('a meal already picked isn’t offered; the place goes in the meal, picked', async () => {
    data.addMoment.mockResolvedValue('din')
    data.addToMoment.mockResolvedValue('new')
    await eat()
    expect(screen.queryByRole('radio', { name: 'Lunch' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Dinner' }))
    type('Where', 'Carmen')
    click('Add to dinner')
    await waitFor(() =>
      expect(data.addToMoment).toHaveBeenCalledWith({
        momentId: 'din',
        kind: 'restaurant',
        name: 'Carmen',
        amount: null,
        pick: true,
      }),
    )
    expect(data.addMoment).toHaveBeenCalledWith({ placeId: 'p1', day: 2, meal: 'dinner' })
  })

  it('I don’t know yet: just the meal', async () => {
    data.addMoment.mockResolvedValue('din')
    await eat()
    fireEvent.click(screen.getByRole('radio', { name: 'Dinner' }))
    click('I don’t know yet: just add the meal')
    await waitFor(() => expect(data.addMoment).toHaveBeenCalledWith({ placeId: 'p1', day: 2, meal: 'dinner' }))
    expect(data.addToMoment).not.toHaveBeenCalled()
  })

  it('a name is needed, and no empty meal is left behind', async () => {
    await eat()
    click('Add to breakfast')
    expect(await screen.findByText('Give it a name.')).toBeInTheDocument()
    expect(data.addMoment).not.toHaveBeenCalled()
  })
})

describe('the rules around it', () => {
  const d = day2()
  it('an idea in a moment isn’t in To try, nor in the ideas', () => {
    expect(isToTry(line('x', 'X', { moment_id: 'mor', day_number: null }) as never)).toBe(false)
    expect(isToTry(line('x', 'X', { day_number: null }) as never)).toBe(true)
    const groups = groupPlaceItems(d.items as never, null, [2], [])
    expect(groups.map((g) => g.key)).toEqual(['day-2'])
  })
  it('a chosen place without a price stays in the food budget', () => {
    const item = line('cev', 'C', { kind: 'restaurant' }) as never
    const est = { dailyEstimates: [{ category: 'food', place_id: 'p1' }] }
    const opt = (amount: number | null) => [{ item_id: 'cev', is_chosen: true, amount }]
    expect(inFoodBudget({ ...est, options: opt(null) } as never, item)).toBe(true)
    expect(inFoodBudget({ ...est, options: opt(20) } as never, item)).toBe(false)
  })
  it('another day’s moments stay there', () => {
    expect(momentsOn(d as never, 'p1', 3)).toEqual([])
    expect(momentsOn(d as never, 'p2', 2)).toEqual([])
  })
})
