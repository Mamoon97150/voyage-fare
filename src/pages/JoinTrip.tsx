import { tr } from '../lib/i18n'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { FormMessage } from '../components/AuthForm'
import { LinkNotice, LinkShell } from '../components/LinkNotice'
import { TripPicture } from '../components/TripPicture'
import { pictureOf } from '../lib/pictures'
import { Loading } from '../lib/auth'
import { useAuth } from '../lib/authContext'
import { explainAuthError } from '../lib/authForm'
import { acceptInvitation, getInvitationPreview, type InvitationPreview } from '../lib/trips'
import { formatDates } from '../lib/tripText'
import { useSaving } from '../lib/useSaving'

/**
 * The page an invitation link opens (mockup invitations-v4, step 2): whose trip it is and
 * who you are on it, then sign up or sign in, and you land on the trip as that traveller.
 * Nothing of the trip's money shows before you're in.
 */
export function JoinTrip() {
  const { token = '' } = useParams()
  const { session } = useAuth()
  const navigate = useNavigate()
  const [preview, setPreview] = useState<InvitationPreview | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string>()
  const { busy, run } = useSaving()
  const [error, setError] = useState<string>()
  const signedIn = Boolean(session)

  useEffect(() => {
    if (session === undefined) return
    let active = true
    getInvitationPreview(token)
      .then((p) => active && setPreview(p))
      .catch((e) => active && setLoadError(explainAuthError(e).message))
    return () => {
      active = false
    }
  }, [token, session])

  if (loadError)
    return (
      <LinkShell>
        <FormMessage tone="error">{loadError}</FormMessage>
      </LinkShell>
    )
  if (session === undefined || preview === undefined) return <Loading />
  if (preview === null) {
    return (
      <LinkShell>
        <LinkNotice title={tr('This link doesn’t work')}>
          {tr('Check you copied the whole link, or ask for a new one.')}
        </LinkNotice>
      </LinkShell>
    )
  }
  // Opening the link again once in: just open the trip.
  if (preview.state === 'joined') return <Navigate to={`/trips/${preview.trip_id}`} replace />

  const who = preview.invited_by_name ?? tr('Someone')
  if (preview.state !== 'open') {
    const why =
      preview.state === 'used'
        ? tr('Someone already joined the trip with this link.')
        : tr('This invitation was cancelled or has expired.')
    return (
      <LinkShell>
        <LinkNotice title={tr('This invitation doesn’t work any more')}>
          {why} {tr('Ask')} {who} {tr('for a new one.')}
        </LinkNotice>
      </LinkShell>
    )
  }

  const next = encodeURIComponent(`/join/${token}`)
  const dates = formatDates(preview.start_date, preview.end_date)
  const where = preview.places.join(', ')
  // From the places' names only: a drawing picked by hand isn't for someone who hasn't joined.
  const picture = pictureOf(preview.places.map((name) => ({ name, nights: null }))) ?? 'bay'

  async function join() {
    setError(undefined)
    await run(async () => {
      const tripId = await acceptInvitation(token)
      navigate(`/trips/${tripId}`, { replace: true })
    }, setError)
  }

  return (
    <LinkShell>
      <div className="pass">
        <div className="pass__trip">
          <p className="hand">
            {who} {tr('invited you to')}
          </p>
          <h1>{preview.trip_name}</h1>
          <TripPicture name={picture} />
          {(dates || where) && (
            <dl>
              {dates && (
                <div>
                  <dt>{tr('When')}</dt>
                  <dd>{dates}</dd>
                </div>
              )}
              {where && (
                <div>
                  <dt>{tr('Where')}</dt>
                  <dd>{where}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
        <div className="pass__you">
          <span className="avatar" aria-hidden="true">
            {preview.traveller_name.slice(0, 1).toUpperCase()}
          </span>
          <p>
            <span className="hand">{tr('on this trip, you are')}</span>
            <b>{preview.traveller_name}</b>
          </p>
          {error && <FormMessage tone="error">{error}</FormMessage>}
          {signedIn ? (
            <button type="button" className="button button--primary button--wide" onClick={join} disabled={busy}>
              {busy ? tr('Joining…') : tr('Join the trip')}
            </button>
          ) : (
            <>
              <Link to={`/sign-up?next=${next}`} className="button button--primary button--wide">
                {tr('Join the trip')}
              </Link>
              <p className="join__small">
                {tr('You’ll create an account.')} {tr('Already have one?')}{' '}
                <Link to={`/sign-in?next=${next}`}>{tr('Sign in')}</Link>
              </p>
            </>
          )}
          <p className="join__small">
            {tr('Not')} {preview.traveller_name}
            {tr('? Ask')} {who} {tr('for your own link.')}
          </p>
        </div>
      </div>
    </LinkShell>
  )
}
