import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { card } from '../test/cards'
import { cartagena, data, detail, open } from '../test/app'

vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
vi.mock('../lib/trips', async () => (await import('../test/fakes')).tripsModule)

// "Opening your notebook…" only when a notebook is being opened (Djamina, 29 Nov).
const never = () => new Promise<never>(() => {})

describe('what it says while it loads', () => {
  it('Your trips: looking for them, not opening a notebook', async () => {
    data.listTrips.mockImplementation(never)
    open('/trips')
    expect(await screen.findByText('Looking for your trips…')).toBeInTheDocument()
    expect(screen.queryByText('Opening your notebook…')).toBeNull()
  })

  it('a trip, first time: opening your notebook', async () => {
    data.getTrip.mockImplementation(never)
    open('/trips/t1')
    expect(await screen.findByText('Opening your notebook…')).toBeInTheDocument()
  })

  it('settings never do: the page is there, and waits', async () => {
    data.getTrip.mockImplementation(never)
    open('/trips/t1/settings')
    expect(await screen.findByRole('link', { name: 'Back to the trip' })).toBeInTheDocument()
    expect(screen.getByText('One moment…')).toBeInTheDocument()
    expect(screen.queryByText('Opening your notebook…')).toBeNull()
  })

  it('from the trip to Budget: the notebook stays open, only the amounts are waited for', async () => {
    data.getTrip.mockResolvedValue(detail({ places: [cartagena] }))
    data.getMoney.mockImplementation(never)
    open('/trips/t1')
    const links = await screen.findAllByRole('link', { name: /Budget/ })
    fireEvent.click(links[0])
    expect(await screen.findByText('One moment…')).toBeInTheDocument()
    expect(screen.queryByText('Opening your notebook…')).toBeNull()
    expect(screen.getAllByText('Colombia').length).toBeGreaterThan(0)
  })

  it('back to Your trips: the shelf at once, and no error if reading it again fails', async () => {
    data.listTrips.mockResolvedValueOnce([card({ name: 'Japan' })])
    open('/trips')
    expect((await screen.findAllByText('Japan')).length).toBeGreaterThan(0)
    data.listTrips.mockRejectedValue(new Error('timeout'))
    fireEvent.click(screen.getAllByRole('link', { name: /^Me|Someday/ })[0])
    fireEvent.click((await screen.findAllByRole('link', { name: 'Your trips' }))[0])
    expect((await screen.findAllByText('Japan')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Something went wrong/)).toBeNull()
  })
})
