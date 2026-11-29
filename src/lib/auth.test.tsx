import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AuthProvider } from './auth'
import { setTexts } from './i18n'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), updateUser: vi.fn(), onAuthStateChange: vi.fn() }))
vi.mock('./supabase', () => ({ supabase: { auth } }))

// Our emails and reminders come in the language the app is read in.
const openAs = async (lang: string | undefined, signedIn = true) => {
  const session = signedIn ? { user: { id: 'u', user_metadata: { lang } } } : null
  auth.getSession.mockResolvedValue({ data: { session } })
  await act(async () => void render(<AuthProvider>x</AuthProvider>))
}
beforeEach(() => {
  vi.clearAllMocks()
  auth.updateUser.mockResolvedValue({})
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe() {} } } })
})
afterEach(() => setTexts('en'))

it('in French: the account learns it, once', async () => {
  setTexts('fr')
  await openAs(undefined)
  expect(auth.updateUser).toHaveBeenCalledWith({ data: { lang: 'fr' } })
  auth.updateUser.mockClear()
  await openAs('fr')
  expect(auth.updateUser).not.toHaveBeenCalled()
})
it('back to English: too; nothing is written for someone who always was', async () => {
  await openAs('fr')
  expect(auth.updateUser).toHaveBeenCalledWith({ data: { lang: 'en' } })
  auth.updateUser.mockClear()
  await openAs(undefined)
  expect(auth.updateUser).not.toHaveBeenCalled()
})
it('signed out: nothing', async () => {
  setTexts('fr')
  await openAs(undefined, false)
  expect(auth.updateUser).not.toHaveBeenCalled()
})
it('no signal: the app opens all the same', async () => {
  setTexts('fr')
  auth.updateUser.mockRejectedValue(new Error('offline'))
  await openAs(undefined)
})
