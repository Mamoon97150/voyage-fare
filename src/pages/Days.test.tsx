import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { cartagena, click, data, detail, open, type } from '../test/app'
import { groupPlaceItems } from '../lib/tripView'
import { inFoodBudget, isToTry } from '../lib/toTry'
import { daySections, momentsOn } from '../lib/moments'
import { tabToDecide } from '../lib/options'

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
    const any = within(screen.getByRole('region', { name: 'Anytime' }))
    expect(any.getByRole('button', { name: 'Change Museum' })).toBeInTheDocument()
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

describe('Compare’s Days', () => {
  const opt = (id: string, item_id: string, name: string, amount: number | null, is_chosen = false) => ({
    id,
    item_id,
    name,
    amount,
    rate: 1,
    currency: 'EUR',
    is_chosen,
    is_favourite: false,
    position: 1,
    note: null,
    details: {},
  })
  const onCompare = async (d: object = day2(), url = '/trips/t1/compare?tab=days&page=p1&day=2') => {
    data.getTrip.mockResolvedValue(d)
    open(url)
    await screen.findByRole('tab', { name: /Days/ })
  }

  it('one tab instead of two; old links land on it; without moments, the old tabs', async () => {
    await onCompare(day2(), '/trips/t1/compare?tab=food&page=p1&day=2')
    expect(screen.getByRole('tab', { name: /Days/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: /Activities|Food/ })).toBeNull()
  })

  it('a database without moments keeps Activities and Food', async () => {
    data.getTrip.mockResolvedValue(detail({ places: [cartagena], items: [line('alone', 'Museum')] }))
    open('/trips/t1/compare?tab=activities&page=p1')
    expect(await screen.findByRole('tab', { name: /Activities/ })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Days/ })).toBeNull()
  })

  it('squares: several; a tick picks, a second takes it off', async () => {
    await onCompare(day2({ options: [opt('o1', 'fort', 'Castillo', 10, true), opt('o2', 'pal', 'Palacio', 8)] }))
    const morning = within(screen.getByRole('region', { name: 'Morning in Cartagena' }))
    expect(morning.getByText('pick several')).toBeInTheDocument()
    expect(morning.getByText('8 €')).toBeInTheDocument()
    fireEvent.click(morning.getByRole('checkbox', { name: 'Pick Palacio' }))
    await waitFor(() => expect(data.pickInMoment).toHaveBeenCalledWith('pal', true))
    expect(morning.getByRole('checkbox', { name: 'Pick Castillo' })).toBeChecked()
    fireEvent.click(morning.getByRole('checkbox', { name: 'Pick Castillo' }))
    await waitFor(() => expect(data.pickInMoment).toHaveBeenCalledWith('fort', false))
  })

  it('circles for a meal; a refusal is said, on that line', async () => {
    data.pickInMoment.mockRejectedValue({
      code: 'P0001',
      message: 'La Cevichería is booked: change it on the trip page first.',
    })
    await onCompare()
    const lunch = within(screen.getByRole('region', { name: 'Lunch' }))
    fireEvent.click(lunch.getByRole('radio', { name: 'Pick La Cevichería' }))
    expect(await lunch.findByText(/La Cevichería is booked/)).toBeInTheDocument()
  })

  it('on the day with no moment: Anytime; off the day goes through the safe way', async () => {
    await onCompare()
    const any = within(screen.getByRole('region', { name: 'Anytime' }))
    fireEvent.click(any.getByRole('checkbox', { name: 'Pick Museum' }))
    await waitFor(() => expect(data.unpickItem).toHaveBeenCalledWith('alone'))
    expect(data.pickInMoment).not.toHaveBeenCalled()
  })

  it('add an idea: not picked, its price with it', async () => {
    data.addToMoment.mockResolvedValue('new')
    await onCompare()
    const evening = within(screen.getByRole('region', { name: 'Evening in Cartagena' }))
    fireEvent.click(evening.getByRole('button', { name: 'Add an idea' }))
    type('Name', 'Sunset boat')
    type(/Price for everyone/, '30')
    click('Add')
    await waitFor(() =>
      expect(data.addToMoment).toHaveBeenCalledWith({
        momentId: 'eve',
        kind: 'activity',
        name: 'Sunset boat',
        amount: 30,
        pick: false,
      }),
    )
  })

  it('a wrong price or no name: said, nothing saved', async () => {
    await onCompare()
    fireEvent.click(within(screen.getByRole('region', { name: 'Lunch' })).getByRole('button', { name: 'Add a place' }))
    type(/Price for everyone/, 'abc')
    click('Add')
    expect(await screen.findByText('Give it a name.')).toBeInTheDocument()
    expect(screen.getByText('Enter an amount, like 30.')).toBeInTheDocument()
    expect(data.addToMoment).not.toHaveBeenCalled()
  })

  it('put it on another moment, a day by itself, or no day; an activity isn’t offered meals', async () => {
    await onCompare()
    click('Details of Palacio')
    const put = screen.getByLabelText('Put Palacio on')
    expect(within(put).queryByRole('option', { name: /Lunch/ })).toBeNull()
    fireEvent.change(put, { target: { value: 'eve' } })
    await waitFor(() => expect(data.putInMoment).toHaveBeenCalledWith('pal', 'eve'))
    fireEvent.change(put, { target: { value: 'day:3' } })
    await waitFor(() => expect(data.setRestaurantDay).toHaveBeenCalledWith('pal', 3))
    expect(data.putInMoment).toHaveBeenCalledWith('pal', null)
  })

  it('No day yet: the ideas waiting, and Put on', async () => {
    await onCompare(day2({ items: [line('isl', 'Rosario islands', { day_number: null })] }))
    fireEvent.click(screen.getByRole('radio', { name: 'No day yet' }))
    fireEvent.change(await screen.findByLabelText('Put Rosario islands on'), { target: { value: 'mor' } })
    await waitFor(() => expect(data.putInMoment).toHaveBeenCalledWith('isl', 'mor'))
  })

  it('on the phone, No day yet stays at hand; the day looked at comes first', async () => {
    await onCompare(day2({ items: [line('isl', 'Rosario islands', { day_number: null })] }))
    fireEvent.click(screen.getByRole('button', { name: /No day yet · 1/ }))
    const put = screen.getByLabelText('Put Rosario islands on')
    const labels = within(put)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(labels.slice(0, 2)).toEqual(['Put on…', 'Day 2 · Evening in Cartagena'])
    expect(labels.indexOf('Day 2 · by itself')).toBeLessThan(labels.indexOf('Day 1 · by itself'))
    fireEvent.change(put, { target: { value: 'day:2' } })
    await waitFor(() => expect(data.setRestaurantDay).toHaveBeenCalledWith('isl', 2))
  })

  it('nothing waiting: no tray', async () => {
    await onCompare()
    expect(screen.queryByRole('button', { name: /No day yet ·/ })).toBeNull()
  })

  it('several providers: which one, and the others a tap away', async () => {
    await onCompare(day2({ options: [opt('a', 'fort', 'Provider A', 45), opt('b', 'fort', 'Provider B', 38, true)] }))
    expect(screen.getByText('with Provider B')).toBeInTheDocument()
    click('Details of Castillo')
    expect(await screen.findByRole('button', { name: /^Change Provider A/ })).toBeInTheDocument()
  })

  it('a line that asks (several options, no moment): its own title, its options in sight', async () => {
    await onCompare(day2({ options: [opt('a', 'alone', 'Gold Museum', 5), opt('b', 'alone', 'Art Museum', 8, true)] }))
    const asked = within(screen.getByRole('region', { name: 'Museum' }))
    expect(screen.getAllByText('pick one')).toHaveLength(2) // the lunch, and this one
    expect(screen.getByRole('heading', { name: 'Museum' })).toBeInTheDocument()
    expect(asked.queryByText('Day 2')).toBeNull()
    expect(asked.getByRole('button', { name: /^Change Gold Museum/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Anytime' })).toBeNull()
  })

  it('one option with its own name: that name, the question under it', async () => {
    await onCompare(day2({ options: [opt('a', 'alone', 'Gold Museum', 5, true)] }))
    const any = within(screen.getByRole('region', { name: 'Anytime' }))
    expect(any.getByText('Gold Museum')).toBeInTheDocument()
    expect(any.getByText('Museum')).toBeInTheDocument()
  })

  it('the demo: everything shows, nothing can be changed', async () => {
    const d = day2()
    await onCompare({ ...d, trip: { ...d.trip, is_demo: true } })
    expect(screen.getByRole('checkbox', { name: 'Pick Palacio' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Add an idea' })).toBeNull()
    click('Details of Palacio')
    expect(screen.queryByLabelText('Put Palacio on')).toBeNull()
  })

  it('what we do, from Compare too', async () => {
    await onCompare()
    click('What we do on day 2')
    expect(screen.getByLabelText('A place, or your own words')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Price, time and more' })).toBeNull()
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
  it('an old dinner line goes at dinner, the rest to Anytime at the end', () => {
    const old = { ...d, items: [...d.items, line('din', 'Celele', { kind: 'restaurant', meal: 'dinner' })] }
    const lines = old.items.filter((i) => (i as { day_number: number }).day_number === 2)
    expect(daySections(old as never, 'p1', 2, lines as never).map((x) => x.title)).toEqual([
      'Morning in Cartagena',
      'Lunch',
      'Evening in Cartagena',
      'Dinner',
      'Anytime',
    ])
  })
  it('a dot on Days: a moment with nothing picked; not when all is picked', () => {
    expect(tabToDecide(d as never, 'days')).toBe(true)
    const done = { ...d, moments: [moment('mor', 'Morning')] }
    expect(tabToDecide(done as never, 'days')).toBe(false)
  })
  it('another day’s moments stay there', () => {
    expect(momentsOn(d as never, 'p1', 3)).toEqual([])
    expect(momentsOn(d as never, 'p2', 2)).toEqual([])
  })
})
