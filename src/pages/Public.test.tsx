import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { data, open } from '../test/app'

vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
vi.mock('../lib/trips', async () => (await import('../test/fakes')).tripsModule)

describe('public pages (review, 1 Dec)', () => {
  it('an address that isn’t ours says so, with a way back', async () => {
    open('/no-such-page')
    expect(await screen.findByRole('heading', { name: 'This page isn’t in the notebook' })).toBeInTheDocument()
  })

  it('a share link that’s off: the same card as the other dead links, with the compass', async () => {
    data.sharedTrip.mockResolvedValue(null)
    open('/s/gone')
    expect(await screen.findByRole('heading', { name: 'This link doesn’t work any more' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voyage Fare' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'What’s Voyage Fare?' })).toHaveAttribute('href', '/')
  })

  it.each([
    ['/', 'A travel notebook for friends and family · Voyage Fare'],
    ['/privacy', 'Privacy · Voyage Fare'],
    ['/no-such-page', 'Voyage Fare'],
  ])('%s has its own tab title', async (path, title) => {
    open(path)
    await waitFor(() => expect(document.title).toBe(title))
  })
})
