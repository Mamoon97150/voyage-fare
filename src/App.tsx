import { count, pageKind } from './lib/stats'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { useEffect } from 'react'
import { clearLinkErrorAtStart, linkError, linkErrorAtStart, linkKind } from './lib/linkAtStart'
import { AuthProvider, RequireAuth, SignedOutOnly } from './lib/auth'
import { OfflineStrip } from './components/PhoneApp'
import { WideHome, WideTrip } from './components/WideFrames'
import { Me } from './pages/Me'
import { Someday } from './pages/Someday'
import { Account } from './pages/Account'
import { Admin } from './pages/Admin'
import { Compare } from './pages/Compare'
import { Demo } from './pages/Demo'
import { ForgotPassword } from './pages/ForgotPassword'
import { Home } from './pages/Home'
import { JoinTrip } from './pages/JoinTrip'
import { LinkExpired } from './pages/LinkExpired'
import { RoutePage } from './pages/RoutePage'
import { NotFound } from './pages/NotFound'
import { PageTitle } from './components/PageTitle'
import { NewTrip } from './pages/NewTrip'
import { ImportIntoTrip, ImportNewTrip } from './pages/ImportFromAi'
import { Privacy } from './pages/Privacy'
import { ResetPassword } from './pages/ResetPassword'
import { SharePage } from './pages/SharePage'
import { SharedTrip } from './pages/SharedTrip'
import { SignIn } from './pages/SignIn'
import { SignUp } from './pages/SignUp'
import { TripPage } from './pages/TripPage'
import { Budget } from './pages/Budget'
import { BookingEmail } from './pages/BookingEmail'
import { WhoPaid } from './pages/WhoPaid'
import { TripSettings } from './pages/TripSettings'
import { Trips } from './pages/Trips'

/**
 * An email link that came back with an error (too old, already used): say so, on its own page.
 * The error is read from the address, or from what was captured before Supabase cleared it.
 */
function LinkErrors() {
  const location = useLocation()
  const onPage = location.pathname === '/link-expired'
  useEffect(() => {
    if (onPage) clearLinkErrorAtStart()
  }, [onPage])
  if (onPage) return null
  const fromAddress = linkError(location) ? linkKind(location.pathname) : null
  const kind = fromAddress ?? linkErrorAtStart()?.kind
  if (!kind) return null
  return <Navigate to={`/link-expired?kind=${kind}`} replace />
}

/** Anonymous numbers: each kind of page seen. */
function PageCount() {
  const page = pageKind(useLocation().pathname)
  useEffect(() => count('page', { page }), [page])
  return null
}

export function AppRoutes() {
  return (
    <>
      <LinkErrors />
      <PageCount />
      <PageTitle />
      <OfflineStrip />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/sign-in"
          element={
            <SignedOutOnly>
              <SignIn />
            </SignedOutOnly>
          }
        />
        <Route
          path="/sign-up"
          element={
            <SignedOutOnly>
              <SignUp />
            </SignedOutOnly>
          }
        />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/join/:token" element={<JoinTrip />} />
        <Route path="/demo/*" element={<Demo />} />
        <Route path="/s/:token/*" element={<SharedTrip />} />
        <Route path="/link-expired" element={<LinkExpired />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route
          path="/trips"
          element={
            <RequireAuth>
              <Trips />
            </RequireAuth>
          }
        />
        <Route
          path="/trips/new"
          element={
            <RequireAuth>
              <WideHome>
                <NewTrip />
              </WideHome>
            </RequireAuth>
          }
        />
        <Route
          path="/trips/import"
          element={
            <RequireAuth>
              <WideHome>
                <ImportNewTrip />
              </WideHome>
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId/import"
          element={
            <RequireAuth>
              <WideTrip>
                <ImportIntoTrip />
              </WideTrip>
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId/booking-email"
          element={
            <RequireAuth>
              <WideTrip>
                <BookingEmail />
              </WideTrip>
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId"
          element={
            <RequireAuth>
              <TripPage />
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId/compare"
          element={
            <RequireAuth>
              <Compare />
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId/budget"
          element={
            <RequireAuth>
              <Budget />
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId/who-paid"
          element={
            <RequireAuth>
              <WhoPaid />
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId/route"
          element={
            <RequireAuth>
              <WideTrip>
                <RoutePage />
              </WideTrip>
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId/settings"
          element={
            <RequireAuth>
              <WideTrip>
                <TripSettings />
              </WideTrip>
            </RequireAuth>
          }
        />
        <Route
          path="/share"
          element={
            <RequireAuth>
              <SharePage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAuth>
              <WideHome size="wide">
                <Admin />
              </WideHome>
            </RequireAuth>
          }
        />
        <Route
          path="/me"
          element={
            <RequireAuth>
              <Me />
            </RequireAuth>
          }
        />
        <Route
          path="/someday"
          element={
            <RequireAuth>
              <Someday />
            </RequireAuth>
          }
        />
        <Route
          path="/account"
          element={
            <RequireAuth>
              <WideHome>
                <Account />
              </WideHome>
            </RequireAuth>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}
