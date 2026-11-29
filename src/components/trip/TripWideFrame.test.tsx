import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DemoContext } from '../../lib/demo'
import { WideBrand } from './TripWideFrame'

vi.mock('../../lib/supabase', async () => (await import('../../test/fakes')).supabaseModule)

const show = (demo: object | null) =>
  render(
    <MemoryRouter>
      <DemoContext value={demo as never}>
        <WideBrand />
      </DemoContext>
    </MemoryRouter>,
  )

describe('the way back on a computer', () => {
  it('to your trips', () => {
    show(null)
    expect(screen.getByRole('link', { name: 'Your trips' })).toHaveAttribute('href', '/trips')
  })
  it('from the demo, a visitor goes to the welcome page, not to a sign-in', () => {
    show({ tripId: 't' })
    expect(screen.getByRole('link', { name: 'Welcome page' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Voyage Fare: welcome page' })).toHaveAttribute('href', '/')
  })
})
