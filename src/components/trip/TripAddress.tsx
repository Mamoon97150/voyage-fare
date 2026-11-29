import { locale, tr } from '../../lib/i18n'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { copyText } from '../../lib/clipboard'
import { foundIn, markTripMail, tripMailAddress, type TripDetail, type TripMail } from '../../lib/trips'
import { formatMoney } from '../../lib/money'
import { useSaving } from '../../lib/useSaving'
import { FormMessage } from '../AuthForm'
import { SketchBox } from '../Sketch'

/*
 * The trip's email address (build 8 step 5b, mockup ai-reading-v5 screens 7–8): in Trip settings,
 * the address to forward bookings to; on the trip, "To review" with what was forwarded.
 */

export function TripAddress({ detail }: { detail: TripDetail }) {
  const [address, setAddress] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const names = detail.travellers.filter((t) => t.user_id).map((t) => t.name)

  useEffect(() => {
    let active = true
    tripMailAddress(detail.trip.id)
      .then((a) => {
        if (!active) return
        setAddress(a)
        if (window.location.hash === '#trip-address')
          // after the page has settled (the sketched boxes draw themselves first)
          setTimeout(() => document.getElementById('trip-address')?.scrollIntoView?.({ block: 'start' }), 300)
      })
      .catch(() => active && setError(tr('The address isn’t available right now.')))
    return () => {
      active = false
    }
  }, [detail.trip.id])

  return (
    <SketchBox weight="light" className="form__sheet trip-address" seed={89}>
      <section id="trip-address" aria-label={tr('The trip’s email address')}>
        <p className="import__kicker">{tr('The trip’s email address')}</p>
        <h2 className="ai-offer__title">{tr('Forward your bookings here')}</h2>
        {error && <FormMessage tone="error">{error}</FormMessage>}
        {address && (
          <div className="booking-match trip-address__box">
            <b className="trip-address__address">{address}</b>
            <button
              type="button"
              className="button button--quiet trip-address__copy"
              onClick={() => void copyText(address).then((ok) => setCopied(ok))}
            >
              {copied ? tr('✓ Copied') : tr('Copy')}
            </button>
          </div>
        )}
        <ol className="trip-address__steps">
          <li>{tr('Open the confirmation email (hotel, airline, Booking…).')}</li>
          <li>
            <b>{tr('Forward')}</b> {tr('it to this address.')}
          </li>
          <li>
            {tr('It shows up in')} <b>{tr('To review')}</b> {tr('at the top of the trip.')}
          </li>
        </ol>
        <p className="ai-who">
          {tr('Only emails')} <b>{tr('from the travellers’ own addresses')}</b>
          {names.length ? ` (${names.join(', ')})` : ''}
          {tr(', the ones they sign in with, are read. Others are ignored. Each one is read by')} <b>{tr('Claude')}</b>{' '}
          {tr('(Anthropic); we keep what it found, not the email.')}
        </p>
        {renewing ? (
          <div className="trip-address__renew">
            <p className="ai-offer__lead">
              {tr('The old address stops working. Forwarding to it won’t reach the trip.')}
            </p>
            <div className="add-item__actions">
              <button type="button" className="button button--quiet" onClick={() => setRenewing(false)}>
                {tr('Keep this one')}
              </button>
              <button
                type="button"
                className="button button--primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setAddress(await tripMailAddress(detail.trip.id, true))
                    setCopied(false)
                    setRenewing(false)
                  }, setError)
                }
              >
                {tr('Get a new address')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" className="button button--quiet button--wide" onClick={() => setRenewing(true)}>
              {tr('Get a new address')}
            </button>
            <p className="hand trip-address__hint">{tr('if it leaked: the old one stops working')}</p>
          </>
        )}
      </section>
    </SketchBox>
  )
}

const when = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' })

/** One line about what the AI found in a forwarded email. */
function summary(mail: TripMail): string {
  const f = foundIn(mail)
  if (mail.problem === 'not_booking') return tr('not a booking confirmation')
  if (mail.problem === 'paused') return tr('not read yet: AI reading is paused')
  if (mail.problem === 'too_long') return tr('too long to read')
  if (!f || mail.problem) return tr('couldn’t be read')
  return [
    tr('Booked'),
    f.price !== null && f.currency ? formatMoney(f.price, f.currency) : null,
    f.confirmation ? `#${f.confirmation}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "To review", at the top of the trip: forwarded emails nobody has checked yet. */
export function ToReview({ detail, onChanged }: { detail: TripDetail; onChanged: () => void }) {
  const { run } = useSaving()
  const [error, setError] = useState<string>()
  const mails = detail.mails ?? []
  if (!mails.length) return null
  return (
    <div className="screen__body screen__body--note">
      <SketchBox tape="mustard" className="to-review" seed={90}>
        <section aria-label={tr('To review')}>
          <p className="import__kicker">
            {tr('To review ·')} {mails.length}
          </p>
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <ul className="to-review__list">
            {mails.map((m) => {
              const f = foundIn(m)
              const readable = f && !m.problem
              return (
                <li key={m.id} className="booking-match">
                  <span>
                    <b>{readable ? (f.name ?? f.provider ?? m.subject) : (m.subject ?? tr('A forwarded email'))}</b>
                    <small>
                      {tr('forwarded by')} {m.forwarder ?? tr('a traveller')} · {when.format(new Date(m.received_at))} ·{' '}
                      {summary(m)}
                    </small>
                  </span>
                  <span className="to-review__acts">
                    {readable && (
                      <Link to={`/trips/${detail.trip.id}/booking-email?mail=${m.id}`} className="link-button">
                        {tr('Check')}
                      </Link>
                    )}
                    <button
                      type="button"
                      className="link-button to-review__drop"
                      onClick={() =>
                        void run(async () => {
                          await markTripMail(m.id, 'dropped')
                          onChanged()
                        }, setError)
                      }
                    >
                      {readable ? tr('Not for this trip') : tr('Remove')}
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="hand">{tr('nothing goes in until someone checks it')}</p>
        </section>
      </SketchBox>
    </div>
  )
}

/**
 * "Bring things in" (build 8½, menus-home-v6): at the end of the trip, where you add things, what
 * was in the ☰ menu: the trip's address to forward bookings to, paste a booking email, import
 * from my AI. Dashed: it's an invitation, not a part of the trip.
 */
export function BringIn({ detail }: { detail: TripDetail }) {
  const [address, setAddress] = useState<string>()
  const [copied, setCopied] = useState(false)
  const tripId = detail.trip.id

  useEffect(() => {
    let active = true
    tripMailAddress(tripId)
      .then((a) => active && setAddress(a))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [tripId])

  return (
    <SketchBox weight="light" dashed className="bring-in" seed={88}>
      <h2 className="bring-in__title">{tr('Bring things in')}</h2>
      <ul className="bring-in__rows">
        <li>
          <span aria-hidden="true">✉</span>
          <span>
            {tr('Forward your bookings')}
            <small>{address ? tr('{0} · they wait in “To review”', address) : tr('to the trip’s own address')}</small>
          </span>
          {address ? (
            <button
              type="button"
              className="link-button"
              onClick={() => void copyText(address).then((ok) => setCopied(ok))}
            >
              {copied ? tr('✓ Copied') : tr('Copy')}
            </button>
          ) : (
            <Link
              to={`/trips/${tripId}/settings#trip-address`}
              className="bring-in__go"
              aria-label={tr('The trip’s address')}
            >
              ›
            </Link>
          )}
        </li>
        <li>
          <span aria-hidden="true">📋</span>
          <Link to={`/trips/${tripId}/booking-email`} className="bring-in__link">
            {tr('Paste a booking email')}
            <small>{tr('when forwarding isn’t handy')}</small>
          </Link>
          <span className="bring-in__go" aria-hidden="true">
            ›
          </span>
        </li>
        <li>
          <span aria-hidden="true">✦</span>
          <Link to={`/trips/${tripId}/import`} className="bring-in__link">
            {tr('Import from my AI')}
            <small>{tr('its answer becomes lines')}</small>
          </Link>
          <span className="bring-in__go" aria-hidden="true">
            ›
          </span>
        </li>
      </ul>
    </SketchBox>
  )
}
