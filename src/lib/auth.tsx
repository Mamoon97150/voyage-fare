import { currentLang, tr } from './i18n'
import { forgetAsOf } from './asOf'
import { tellWorker } from './pwa'
import { forgetTrips } from './tripCache'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { AuthContext, useAuth, type AuthState } from './authContext'
import { safeNext } from './authForm'
import { supabase } from './supabase'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    forgetTrips()
    return { session: undefined }
  })
  const user = useRef<string | undefined>(undefined)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      user.current = data.session?.user.id
      tellLanguage(data.session?.user.user_metadata?.lang as string | undefined, Boolean(data.session))
      setState({ session: data.session })
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Signed out: the trips kept on this phone for offline reading go too (build 10).
      if (event === 'SIGNED_OUT') tellWorker({ type: 'forget-trips' })
      // Someone else on this phone: nothing of the previous account stays in memory.
      if (event === 'SIGNED_OUT' || (user.current && user.current !== session?.user.id)) {
        forgetTrips()
        forgetAsOf()
      }
      user.current = session?.user.id
      setState({ session })
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  return <AuthContext value={state}>{children}</AuthContext>
}

/** Our emails and reminders come in the language the app is read in: kept with the account. */
function tellLanguage(known: string | undefined, signedIn: boolean) {
  if (signedIn && (known ?? 'en') !== currentLang())
    void supabase.auth.updateUser({ data: { lang: currentLang() } }).catch(() => {}) // the next opening tries again
}

/** A calm placeholder while the session is being read: never flash the wrong page. */
export function Loading({ what = 'page' }: { what?: 'notebook' | 'trips' | 'page' }) {
  return (
    <p className="loading" role="status">
      {what === 'notebook'
        ? tr('Opening your notebook…')
        : what === 'trips'
          ? tr('Looking for your trips…')
          : tr('One moment…')}
    </p>
  )
}

/** Pages that need an account. Signed out → sign in, then come back here. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const location = useLocation()
  if (session === undefined) return <Loading />
  if (session === null) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/sign-in?next=${next}`} replace />
  }
  return children
}

/**
 * Sign in / create account: already signed in → the page asked for, else the trips.
 * This also runs the instant sign-in succeeds, so it must honour "next" too (it used to win
 * the race and always land on Your trips).
 */
export function SignedOutOnly({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const location = useLocation()
  if (session === undefined) return <Loading />
  if (session) return <Navigate to={safeNext(new URLSearchParams(location.search).get('next'))} replace />
  return children
}
