import { fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { open } from '../test/app'

vi.mock('../lib/supabase', async () => (await import('../test/fakes')).supabaseModule)
vi.mock('../lib/trips', async () => (await import('../test/fakes')).tripsModule)

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('without PostHog, the page doesn’t speak of it', async () => {
  open('/privacy')
  expect(await screen.findByRole('heading', { name: 'Privacy' })).toBeInTheDocument()
  expect(screen.queryByText(/PostHog/)).toBeNull()
  expect(screen.queryByRole('switch', { name: /Count my visits/ })).toBeNull()
})

it('the browser already says no: said so, no switch that would do nothing', async () => {
  vi.stubGlobal('navigator', { ...navigator, userAgent: 'test', language: 'en', globalPrivacyControl: true })
  vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test')
  open('/privacy')
  expect(await screen.findByText(/Your browser asks not to be counted/)).toBeInTheDocument()
  expect(screen.queryByRole('switch')).toBeNull()
})

it('with it, the page says what’s counted, and the switch stops it', async () => {
  const sent = vi.fn(() => Promise.resolve(new Response()))
  vi.stubGlobal('fetch', sent)
  vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test')
  open('/privacy')
  const choice = await screen.findByRole('switch', { name: /Count my visits/ })
  expect(screen.getByText(/counts anonymous visits/)).toBeInTheDocument()
  expect(sent).toHaveBeenCalledTimes(1) // this page
  fireEvent.click(choice)
  expect(choice).toHaveAttribute('aria-checked', 'false')
  expect(localStorage.getItem('vf-no-stats')).toBe('1')
})
