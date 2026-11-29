import { tr } from '../lib/i18n'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { AiProblem, Reading, WhereItGoes } from '../components/AiReading'
import { FormMessage } from '../components/AuthForm'
import { SketchBox } from '../components/Sketch'
import { planBooking, priceNow } from '../lib/bookingEmail'
import { Loading } from '../lib/auth'
import { formatMoney } from '../lib/money'
import { canPaste } from '../lib/pwa'
import { fetchRate } from '../lib/rates'
import {
  applyBooking,
  foundIn,
  markTripMail,
  readBooking,
  type FoundBooking,
  type Item,
  type TripDetail,
} from '../lib/trips'
import { formatDates } from '../lib/tripText'
import { useSaving } from '../lib/useSaving'
import { useTrip } from '../lib/useTrip'
import { Icon } from '../components/Icon'

/*
 * "Paste a booking email" (build 8 step 5a, mockup ai-reading-v5 screens 3–4), /trips/:id/booking-email.
 * Paste the confirmation → Claude reads it → which line it goes on (Not this one / a new line) and
 * what changes → one tap marks it booked. Nothing is saved before that tap.
 * ?mail=<id> (step 5b): a forwarded email from "To review", already read on the server.
 */

const NEW = 'new'

export function BookingEmail() {
  const { tripId = '' } = useParams()
  const { detail, loadError } = useTrip(tripId)
  if (detail === undefined && !loadError) return <Loading />
  if (loadError || !detail || detail.trip.is_demo)
    return (
      <Shell back={`/trips/${tripId}`} title={tr('Paste a booking email')}>
        <FormMessage tone="error">{loadError ?? tr('This trip isn’t here.')}</FormMessage>
      </Shell>
    )
  return <BookingEmailFor detail={detail} />
}

function Shell({
  back,
  title,
  sub,
  children,
}: {
  back: string
  title: string
  sub?: string
  children: React.ReactNode
}) {
  return (
    <div className="screen import">
      <header className="screen__top">
        <Link to={back} className="screen__back" aria-label={tr('Back')}>
          ‹
        </Link>
        <div className="screen__heading">
          <h1 className="screen__title">{title}</h1>
          {sub && <p className="screen__sub">{sub}</p>}
        </div>
      </header>
      <div className="screen__body">{children}</div>
    </div>
  )
}

function BookingEmailFor({ detail }: { detail: TripDetail }) {
  const back = `/trips/${detail.trip.id}`
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const mail = detail.mails?.find((m) => m.id === params.get('mail'))
  const forwarded = mail ? foundIn(mail) : null
  const [text, setText] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [found, setFound] = useState<FoundBooking | null>(null)

  if (forwarded && mail)
    return <Found detail={detail} found={forwarded} mailId={mail.id} onBack={() => navigate(back)} />
  if (params.get('mail'))
    return (
      <Shell back={back} title={tr('From the email')}>
        <FormMessage tone="info">{tr('This email was already checked.')}</FormMessage>
      </Shell>
    )
  if (found) return <Found detail={detail} found={found} onBack={() => setFound(null)} />

  async function read() {
    setReading(true)
    setError(null)
    try {
      setFound(await readBooking(text))
    } catch (e) {
      setError(e)
    } finally {
      setReading(false)
    }
  }

  return (
    <Shell back={back} title={tr('Paste a booking email')} sub={detail.trip.name}>
      {error !== null && <AiProblem error={error} />}
      <SketchBox tape="mustard" className="import__sheet" seed={84}>
        <label htmlFor="booking-email">
          <b>{tr('The confirmation email')}</b>
        </label>
        <p className="ai-offer__lead">
          {tr(
            'From the hotel, the airline, Booking… Open it, select all, copy, paste here. It finds the line and marks it booked.',
          )}
        </p>
        <div className="import__paste">
          <textarea
            id="booking-email"
            className="field__input import__answer"
            placeholder={tr('Paste the email…')}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setError(null)
            }}
          />
          {canPaste() && (
            <button
              type="button"
              className="paste-button import__paste-button"
              onClick={() =>
                void navigator.clipboard
                  .readText()
                  .then((t) => setText(t))
                  .catch(() => {})
              }
            >
              <Icon name="paste" size={16} /> {tr('Paste')}
            </button>
          )}
        </div>
        <WhereItGoes short />
        {reading ? (
          <Reading />
        ) : (
          <div className="add-item__actions">
            <Link to={back} className="button button--quiet">
              {tr('Cancel')}
            </Link>
            <button
              type="button"
              className="button button--primary"
              disabled={!text.trim()}
              onClick={() => void read()}
            >
              {tr('Read it')}
            </button>
          </div>
        )}
      </SketchBox>
      <p className="hand import__hint">{tr('nothing is saved before you check it')}</p>
    </Shell>
  )
}

const placeOf = (detail: TripDetail, item: Item) => detail.places.find((p) => p.id === item.place_id)?.name ?? null

/** Which option gets booked: the chosen one, else the one named in the email, else a new one. */
function optionNote(detail: TripDetail, item: Item, name: string | null): string {
  const options = detail.options.filter((o) => o.item_id === item.id)
  const chosen = options.find((o) => o.is_chosen)
  if (chosen) return options.length > 1 ? tr('{0} (chosen)', chosen.name) : item.status
  const same = name ? options.find((o) => o.name.trim().toLowerCase() === name.trim().toLowerCase()) : undefined
  if (same) return tr('books {0}', same.name)
  return options.length ? (name ? tr('adds {0} as an option', name) : tr('adds it as an option')) : item.status
}

function Found({
  detail,
  found,
  mailId,
  onBack,
}: {
  detail: TripDetail
  found: FoundBooking
  /** From "To review": marked done once saved, or dropped. */
  mailId?: string
  onBack: () => void
}) {
  const navigate = useNavigate()
  const plan = useMemo(() => planBooking(detail, found), [detail, found])
  const [target, setTarget] = useState<string>(plan.match?.id ?? NEW)
  const [picking, setPicking] = useState(false)
  const item = detail.items.find((i) => i.id === target) ?? null
  const trip = detail.trip.currency
  const currency =
    found.currency?.toUpperCase() && /^[A-Z]{3}$/.test(found.currency.toUpperCase())
      ? found.currency.toUpperCase()
      : trip
  const [rate, setRate] = useState<number | null | undefined>(currency === trip ? 1 : undefined)
  const [attempt, setAttempt] = useState(0)
  const { busy, run } = useSaving()
  const [saveError, setSaveError] = useState<string>()

  useEffect(() => {
    if (currency === trip || found.price === null) return
    let active = true
    void fetchRate(currency, trip).then((r) => active && setRate(r))
    return () => {
      active = false
    }
  }, [currency, trip, found.price, attempt])

  if (!found.is_booking)
    return (
      <Shell back={`/trips/${detail.trip.id}`} title={tr('From the email')}>
        <FormMessage tone="error">
          {tr(
            'This doesn’t look like a booking confirmation. Paste the email that confirms the booking (with its number).',
          )}
        </FormMessage>
        <button type="button" className="button button--quiet button--wide" onClick={onBack}>
          {tr('Back to the text')}
        </button>
      </Shell>
    )

  const before = item ? priceNow(detail, item) : null
  const paid = item?.status === 'paid'
  const link = found.link && /^https?:\/\//i.test(found.link) ? found.link : null
  const dates = found.start_date ? formatDates(found.start_date, found.end_date ?? found.start_date) : null
  const needsRate = found.price !== null && currency !== trip
  const notes = [...plan.notes]
  if (
    item &&
    before &&
    found.price !== null &&
    (before.currency !== currency || Math.abs(before.amount - found.price) >= 0.01)
  )
    notes.push(
      tr(
        item.status === 'chosen' || !item.actual_amount
          ? 'The price was {0} (estimated). The email says {1}: it takes the email’s.'
          : 'The price was {0}. The email says {1}: it takes the email’s.',
        formatMoney(before.amount, before.currency),
        formatMoney(found.price, currency),
      ),
    )
  if (paid) notes.push(tr('This line is already paid: it stays paid. Only the confirmation number and link are added.'))

  async function save() {
    setSaveError(undefined)
    await run(async () => {
      await applyBooking({
        tripId: detail.trip.id,
        itemId: item?.id ?? null,
        kind: plan.kind,
        name: plan.name,
        placeId: item ? null : plan.placeId,
        dayNumber: item ? null : plan.dayNumber,
        optionName: plan.optionName,
        amount: paid ? null : found.price,
        currency: paid ? null : currency,
        rate: paid || found.price === null ? null : (rate ?? null),
        ref: found.confirmation,
        link,
      })
      if (mailId) await markTripMail(mailId, 'done')
      navigate(`/trips/${detail.trip.id}`, {
        state: {
          note: tr(paid ? 'From the email: {0} is paid.' : 'From the email: {0} is booked.', item?.name ?? plan.name),
        },
      })
    }, setSaveError)
  }

  return (
    <div className="screen import">
      <header className="screen__top">
        <button type="button" className="screen__back" aria-label={tr('Back to the text')} onClick={onBack}>
          ‹
        </button>
        <div className="screen__heading">
          <h1 className="screen__title">{tr('From the email')}</h1>
          <p className="screen__sub">{tr('check, then save')}</p>
        </div>
      </header>
      <div className="screen__body">
        {saveError && <FormMessage tone="error">{saveError}</FormMessage>}
        <SketchBox tape="mustard" className="import__sheet" seed={85}>
          <p className="import__kicker">{item ? tr('It goes on this line') : tr('Not in the trip yet')}</p>
          <div className="booking-match">
            <span>
              <b>{item?.name ?? plan.name}</b>
              <small>
                {item
                  ? [placeOf(detail, item), optionNote(detail, item, plan.optionName)].filter(Boolean).join(' · ')
                  : [
                      detail.places.find((p) => p.id === plan.placeId)?.name ?? tr('the whole trip'),
                      tr('a new line'),
                    ].join(' · ')}
              </small>
            </span>
            <button type="button" className="link-button" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>
              {item ? tr('Not this one') : tr('Pick a line')}
            </button>
          </div>
          {picking && (
            <div className="field">
              <label className="field__label" htmlFor="booking-line">
                {tr('Which line?')}
              </label>
              <select
                id="booking-line"
                className="field__input"
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value)
                  setPicking(false)
                }}
              >
                <option value={NEW}>
                  {tr('A new line:')} {plan.name}
                </option>
                {plan.choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {placeOf(detail, c) ? ` · ${placeOf(detail, c)}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <dl className="booking-found">
            <div>
              <dt>{tr('Status')}</dt>
              <dd className="booking-found__status">{paid ? tr('Paid') : tr('Booked')}</dd>
            </div>
            <div>
              <dt>{tr('Price')}</dt>
              <dd className="num">
                {found.price === null ? (
                  <span className="booking-found__none">{tr('not in the email')}</span>
                ) : (
                  <>
                    {before && notes.some((n) => n.startsWith(tr('The price was'))) && !paid && (
                      <s className="booking-found__was">{formatMoney(before.amount, before.currency)}</s>
                    )}
                    {formatMoney(found.price, currency)}
                  </>
                )}
              </dd>
            </div>
            {dates && (
              <div>
                <dt>{tr('Dates')}</dt>
                <dd>{dates}</dd>
              </div>
            )}
            <div>
              <dt>{tr('Confirmation')}</dt>
              <dd>{found.confirmation ?? <span className="booking-found__none">{tr('not in the email')}</span>}</dd>
            </div>
            {link && (
              <div>
                <dt>{tr('Booking link')}</dt>
                <dd className="booking-found__link">{link.replace(/^https?:\/\//, '')}</dd>
              </div>
            )}
          </dl>
          {needsRate && rate === null && (
            <p className="form-message form-message--error" role="alert">
              {tr('We couldn’t get today’s rate for')} {currency}
              {tr('. Check your connection, then')}{' '}
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setRate(undefined)
                  setAttempt((n) => n + 1)
                }}
              >
                {tr('try again')}
              </button>
              .
            </p>
          )}
          {notes.map((n) => (
            <p key={n} className="form-message form-message--info">
              {n}
            </p>
          ))}
          <div className="add-item__actions">
            {mailId ? (
              <button
                type="button"
                className="button button--quiet"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await markTripMail(mailId, 'dropped')
                    navigate(`/trips/${detail.trip.id}`)
                  }, setSaveError)
                }
              >
                {tr('Not for this trip')}
              </button>
            ) : (
              <button type="button" className="button button--quiet" onClick={onBack}>
                {tr('Cancel')}
              </button>
            )}
            <button
              type="button"
              className="button button--primary"
              disabled={busy || (needsRate && !rate)}
              onClick={() => void save()}
            >
              {busy
                ? tr('Saving…')
                : item
                  ? paid
                    ? tr('Add the details')
                    : tr('Mark it booked')
                  : tr('Add it, booked')}
            </button>
          </div>
        </SketchBox>
      </div>
    </div>
  )
}
