import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { card } from '../test/cards'
import { cartagena, data, detail, open, trip } from '../test/app'

vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
vi.mock('../lib/trips', async () => (await import('../test/fakes')).tripsModule)

const src = () => document.querySelector('.trip-picture')?.getAttribute('src')
const withPicture = (picture: string | null | undefined) => detail({ trip: { ...trip, picture }, places: [cartagena] })

describe('a picture for each trip', () => {
  it('Your trips: the one the places ask for', async () => {
    data.listTrips.mockResolvedValue([
      card({ name: 'Japan', places: [{ id: 'p', name: 'Kyoto', nights: 3, country: 'Japan' }] }),
    ])
    open('/trips')
    expect((await screen.findAllByText('Japan')).length).toBeGreaterThan(0)
    expect(src()).toMatch(/\/trips\/japan-day(-s)?\.webp$/)
  })

  it('Trip settings: picked from the places, then another one, kept', async () => {
    data.getTrip.mockResolvedValue(withPicture(null))
    data.setTripPicture.mockResolvedValue(undefined)
    open('/trips/t1/settings')
    expect(await screen.findByText('Picked from your places.')).toBeInTheDocument()
    expect(src()).toContain('colonial-day.webp')
    fireEvent.click(screen.getByRole('button', { name: 'Change the picture' }))
    expect(screen.getAllByRole('radio', { name: /./ }).length).toBeGreaterThanOrEqual(40)
    expect(screen.getByRole('radio', { name: 'Colonial town' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Celebration' }))
    await waitFor(() => expect(data.setTripPicture).toHaveBeenCalledWith('t1', 'celebration'))
  })

  it('one picked: back to the places’ in one tap', async () => {
    data.getTrip.mockResolvedValue(withPicture('festival'))
    data.setTripPicture.mockResolvedValue(undefined)
    open('/trips/t1/settings')
    expect(await screen.findByText('You picked it.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pick it from the places' }))
    await waitFor(() => expect(data.setTripPicture).toHaveBeenCalledWith('t1', null))
  })

  it('the database without pictures yet: no picker, nothing breaks', async () => {
    data.getTrip.mockResolvedValue(withPicture(undefined))
    open('/trips/t1/settings')
    await screen.findByText('Main currency')
    expect(screen.queryByText('Picture')).toBeNull()
  })
})
