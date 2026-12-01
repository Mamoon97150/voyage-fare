import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { cartagena, click, data, detail, open, trip } from '../test/app'

vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
vi.mock('../lib/trips', async () => (await import('../test/fakes')).tripsModule)

describe('feedback from inside a trip (1 Dec)', () => {
  it.each([
    ['/trips/t1', 'Trip · Colombia'],
    ['/trips/t1/compare', 'Compare · Colombia'],
    ['/trips/t1/budget', 'Budget · Colombia'],
    ['/trips/t1/who-paid', 'Who paid · Colombia'],
    ['/trips/t1/route', 'The route · Colombia'],
    ['/trips/t1/settings', 'Trip settings · Colombia'],
  ])('%s: the message says that page', async (path, page) => {
    data.getTrip.mockResolvedValue(detail({ places: [cartagena] }))
    data.getMoney.mockResolvedValue({
      travellerCategories: [],
      categories: [],
      balances: [],
      repayments: [],
      settlement: [],
      pairs: [],
      payments: [],
      left: [],
      groups: [],
    })
    data.sendFeedback.mockResolvedValue(undefined)
    open(path)
    fireEvent.click(await screen.findByRole('button', { name: 'Send feedback' }))
    expect(screen.getByText(page)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'An idea' }))
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'A bigger button' } })
    click('Send')
    await waitFor(() =>
      expect(data.sendFeedback).toHaveBeenCalledWith(expect.objectContaining({ page, message: 'A bigger button' })),
    )
    expect(await screen.findByText('Thank you, Ana!')).toBeInTheDocument()
  })

  it('not in the demo', async () => {
    data.getTrip.mockResolvedValue(detail({ places: [cartagena], trip: { ...trip, is_demo: true } }))
    data.getDemoTripId.mockResolvedValue('t1')
    open('/demo')
    expect(await screen.findAllByText('Cartagena')).not.toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Send feedback' })).toBeNull()
  })
})
