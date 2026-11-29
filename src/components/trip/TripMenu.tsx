import { tr } from '../../lib/i18n'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AI_QUESTIONS, aiTextSize, tripForAi } from '../../lib/aiText'
import { copyText } from '../../lib/clipboard'
import { useAuth } from '../../lib/authContext'
import { useDemo, useViewer } from '../../lib/demo'
import {
  duplicateTrip,
  getMoney,
  setShare,
  shareLink,
  shareUrl,
  stopShare,
  type ShareLink,
  type TripDetail,
  type TripMoney,
} from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'
import { plural } from '../../lib/tripText'
import { SketchBox } from '../Sketch'
import { Icon } from '../Icon'

/*
 * ↗ Share (build 8½, mockup menus-home-v6, 16 Nov): replaces the ☰ menu. One sheet, three groups:
 * plan it together (invite), let someone look (read-only link), for your AI (copy the trip, import
 * its answer). The rest of the old menu went where it's used: ⚙ by the trip's name, "Bring things
 * in" at the end of the trip, "Start a new trip from this one" in Trip settings.
 */

export function TripShare({ detail }: { detail: TripDetail }) {
  const demo = useDemo()
  const [hub, setHub] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [copied, setCopied] = useState(false)
  // Through a read-only share link, there's nothing to do with the trip.
  const hidden = Boolean(demo?.share)
  const tripId = detail.trip.id

  useEffect(() => {
    if (!hub && !sheet && !sharing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setHub(false)
      setSheet(false)
      setSharing(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [hub, sheet, sharing])

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 5000)
    return () => clearTimeout(t)
  }, [copied])

  if (hidden) return null
  return (
    <>
      <button
        type="button"
        className="round-button trip-tools__share"
        aria-haspopup="dialog"
        aria-label={tr('Share the trip')}
        onClick={() => setHub(true)}
      >
        ↗
      </button>
      {hub && (
        <>
          <div className="trip-menu__scrim" aria-hidden="true" onClick={() => setHub(false)} />
          <div className="copy-ai" role="dialog" aria-modal="true" aria-labelledby="share-hub-title">
            <SketchBox tape="mustard" className="copy-ai__sheet share-hub" seed={43}>
              <button type="button" className="copy-ai__close" aria-label={tr('Close')} onClick={() => setHub(false)}>
                ✕
              </button>
              <h2 id="share-hub-title" className="copy-ai__title">
                {tr('Share the trip')}
              </h2>
              <p className="copy-ai__lead">{tr('with people, or with your own AI')}</p>
              {!demo && (
                <section className="share-hub__group" aria-labelledby="share-hub-together">
                  <h3 id="share-hub-together">{tr('Plan it together')}</h3>
                  <p>{tr('Invite someone: they get their own link, and their share is right from the start.')}</p>
                  <Link
                    to={`/trips/${tripId}/settings#travellers`}
                    className="button button--small"
                    onClick={() => setHub(false)}
                  >
                    {tr('+ Invite someone')}
                  </Link>
                </section>
              )}
              {!demo && (
                <section className="share-hub__group" aria-labelledby="share-hub-look">
                  <h3 id="share-hub-look">{tr('Let someone look')}</h3>
                  <p>{tr('A read-only link: they see the trip, they can’t change anything. Turn it off any time.')}</p>
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => {
                      setHub(false)
                      setSharing(true)
                    }}
                  >
                    {tr('Share a read-only link')}
                  </button>
                </section>
              )}
              <section className="share-hub__group" aria-labelledby="share-hub-ai">
                <h3 id="share-hub-ai">{tr('For your AI')}</h3>
                <p>{tr('Give your assistant the whole trip, or bring its answer back in.')}</p>
                <div className="share-hub__acts">
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => {
                      setHub(false)
                      setSheet(true)
                    }}
                  >
                    <Icon name="ai" size={18} /> {tr('Copy the trip for my AI')}
                  </button>
                  {!demo && (
                    <Link to={`/trips/${tripId}/import`} className="button button--small" onClick={() => setHub(false)}>
                      {tr('Import its answer')}
                    </Link>
                  )}
                </div>
              </section>
            </SketchBox>
          </div>
        </>
      )}
      {sheet && (
        <CopyForAi
          detail={detail}
          onClose={() => setSheet(false)}
          onCopied={() => {
            setSheet(false)
            setCopied(true)
          }}
        />
      )}
      {sharing && <ShareSheet detail={detail} onClose={() => setSharing(false)} />}
      {copied && (
        <div className="copied-note" role="status">
          <b>{tr('Copied')}</b>
          <p>{tr('Open Claude, ChatGPT or any AI, and paste it in a new chat.')}</p>
          <p className="hand">{tr('it doesn’t change anything here: your AI just reads it')}</p>
        </div>
      )}
    </>
  )
}

/** The sheet: two switches, a question if you want one, a peek, and one button. */
function CopyForAi({ detail, onClose, onCopied }: { detail: TripDetail; onClose: () => void; onCopied: () => void }) {
  const { session } = useAuth()
  const viewer = useViewer(detail, session?.user.id)
  const [whoPaid, setWhoPaid] = useState(true)
  const [realNames, setRealNames] = useState(true)
  const [question, setQuestion] = useState<string | null>(null)
  const [money, setMoney] = useState<TripMoney | null>(null)
  const [moneyReady, setMoneyReady] = useState(false)
  const [error, setError] = useState<string>()
  const solo = detail.travellers.length <= 1

  // Who owes whom comes from Who paid's settlement.
  useEffect(() => {
    let active = true
    if (!solo)
      getMoney(detail.trip.id)
        .then((m) => active && setMoney(m))
        .catch(() => active && setMoney(null))
        .finally(() => active && setMoneyReady(true))
    return () => {
      active = false
    }
  }, [detail.trip.id, solo])

  const text = useMemo(
    () => tripForAi(detail, { whoPaid, realNames, viewer, money, question }),
    [detail, whoPaid, realNames, viewer, money, question],
  )
  const peek = text.split('\n').slice(0, 6).join('\n')
  const places = detail.places.length

  async function copy() {
    setError(undefined)
    if (await copyText(text)) onCopied()
    else setError(tr('The phone didn’t allow copying. Try again, or press and hold to copy.'))
  }

  return (
    <>
      <div className="trip-menu__scrim" aria-hidden="true" onClick={onClose} />
      <div className="copy-ai" role="dialog" aria-modal="true" aria-labelledby="copy-ai-title">
        <SketchBox tape="mustard" className="copy-ai__sheet" seed={42}>
          <button type="button" className="copy-ai__close" aria-label={tr('Close')} onClick={onClose}>
            ✕
          </button>
          <h2 id="copy-ai-title" className="copy-ai__title">
            {tr('Copy the trip for my AI')}
          </h2>
          <p className="copy-ai__lead">
            {tr(
              'The whole trip as text, to paste into Claude, ChatGPT or any AI. Nothing is sent from here: you choose where you paste it.',
            )}
          </p>
          {!solo && (
            <Switch
              label={tr('Who paid what')}
              hint={tr('payments and who owes whom')}
              on={whoPaid}
              onChange={setWhoPaid}
            />
          )}
          <Switch
            label={tr('Real names')}
            hint={tr('off: Traveller A, B, C…')}
            on={realNames}
            onChange={setRealNames}
          />
          <p className="copy-ai__label" id="copy-ai-q">
            {tr('Add a question')} <span>{tr('(optional)')}</span>
          </p>
          <div className="chips" role="radiogroup" aria-labelledby="copy-ai-q">
            {AI_QUESTIONS.map((q) => (
              <button
                key={q.key}
                type="button"
                role="radio"
                className="chip"
                aria-checked={question === q.text}
                onClick={() => setQuestion(question === q.text ? null : q.text)}
              >
                {q.label}
              </button>
            ))}
          </div>
          <pre className="copy-ai__peek" aria-label={tr('The start of the text')}>
            {peek}
          </pre>
          <p className="copy-ai__size">
            {aiTextSize(text)} · {places} {places === 1 ? 'place' : 'places'}
          </p>
          {error && <p className="field__error">{error}</p>}
          <button
            type="button"
            className="button button--primary button--wide"
            disabled={!solo && whoPaid && !moneyReady}
            onClick={() => void copy()}
          >
            {!solo && whoPaid && !moneyReady ? tr('Adding who owes whom…') : tr('Copy the trip')}
          </button>
        </SketchBox>
      </div>
    </>
  )
}

function Switch({
  label,
  hint,
  on,
  onChange,
}: {
  label: string
  hint: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <button type="button" role="switch" aria-checked={on} className="copy-ai__switch" onClick={() => onChange(!on)}>
      <span>
        {label}
        <small>{hint}</small>
      </span>
      <span className={`toggle-pill${on ? ' toggle-pill--on' : ''}`} aria-hidden="true" />
    </button>
  )
}

/**
 * "Share a read-only link" (build 8 step 6, mockup share-link-v5): the link (made the first time),
 * Copy or Send it…, what it shows (prices, names), and turning it off.
 */
function ShareSheet({ detail, onClose }: { detail: TripDetail; onClose: () => void }) {
  const [link, setLink] = useState<ShareLink | null>()
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const tripId = detail.trip.id

  useEffect(() => {
    let active = true
    shareLink(tripId)
      .then((l) => active && setLink(l))
      .catch(() => active && setError(tr('The link isn’t available right now.')))
    return () => {
      active = false
    }
  }, [tripId])

  const url = link ? shareUrl(link.token) : ''
  const canSend = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const change = (prices: boolean, names: boolean) => {
    if (!link) return
    const before = link
    setLink({ ...link, show_prices: prices, show_names: names })
    void run(
      () => setShare(tripId, prices, names),
      (m) => {
        setLink(before)
        setError(m)
      },
    )
  }

  return (
    <>
      <div className="trip-menu__scrim" aria-hidden="true" onClick={onClose} />
      <div className="copy-ai" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <SketchBox tape="mustard" className="copy-ai__sheet" seed={92}>
          <button type="button" className="copy-ai__close" aria-label={tr('Close')} onClick={onClose}>
            ✕
          </button>
          <h2 id="share-title" className="copy-ai__title">
            {tr('Share a read-only link')}
          </h2>
          <p className="copy-ai__lead">{tr('Anyone with the link sees the trip. They can’t change anything.')}</p>
          {error && <p className="field__error">{error}</p>}
          {link === undefined && !error && <p className="loading">{tr('Making the link…')}</p>}
          {link && (
            <>
              <div className="booking-match share__link">
                <b className="share__url">{url.replace(/^https?:\/\//, '')}</b>
                <button
                  type="button"
                  className="button button--quiet trip-address__copy"
                  onClick={() => void copyText(url).then((ok) => setCopied(ok))}
                >
                  {copied ? tr('✓ Copied') : tr('Copy')}
                </button>
              </div>
              {canSend && (
                <button
                  type="button"
                  className="button button--primary button--wide"
                  onClick={() =>
                    void navigator
                      .share({ title: detail.trip.name, text: tr('{0} on Voyage Fare', detail.trip.name), url })
                      .catch(() => {})
                  }
                >
                  <span className="ai-icon" aria-hidden="true">
                    ↗
                  </span>
                  {tr('Send it…')}
                </button>
              )}
              <p className="copy-ai__label">{tr('What they see')}</p>
              <Switch
                label={tr('Prices and the budget')}
                hint={tr('off: just the route, places, days and ideas')}
                on={link.show_prices}
                onChange={(on) => change(on, link.show_names)}
              />
              <Switch
                label={tr('Travellers’ names')}
                hint={tr('off: “Traveller 1”, “Traveller 2”')}
                on={link.show_names}
                onChange={(on) => change(link.show_prices, on)}
              />
              <p className="share__never">
                {tr('Never in the link:')} <b>{tr('who paid what')}</b> {tr('and the balances,')}{' '}
                <b>{tr('booking numbers and files')}</b>
                {tr(', the trip’s email address.')}
              </p>
              <div className="share__acts">
                <button
                  type="button"
                  className="link-button share__off"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await stopShare(tripId)
                      onClose()
                    }, setError)
                  }
                >
                  {tr('Turn the link off')}
                </button>
                <button type="button" className="button button--quiet" onClick={onClose}>
                  {tr('Done')}
                </button>
              </div>
            </>
          )}
        </SketchBox>
      </div>
    </>
  )
}

/** "A new trip from this one" (mockup duplicate-v5): a name, who comes, the options or only what was chosen. */
export function NewTripFromThis({ detail, onClose }: { detail: TripDetail; onClose: () => void }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const { busy, run } = useSaving()
  const me = detail.travellers.find((t) => t.user_id && t.user_id === session?.user.id) ?? null
  const others = detail.travellers.filter((t) => t.id !== me?.id)
  const [name, setName] = useState(tr('{0} again', detail.trip.name))
  const [coming, setComing] = useState<string[]>(others.map((t) => t.id))
  const [allOptions, setAllOptions] = useState(true)
  const [error, setError] = useState<string>()
  const lines = detail.items.filter((i) => i.status !== 'dropped').length
  const places = detail.places.length

  async function start() {
    setError(undefined)
    if (!name.trim()) {
      setError(tr('Give the new trip a name.'))
      return
    }
    await run(async () => {
      const id = await duplicateTrip({ tripId: detail.trip.id, name: name.trim(), travellers: coming, allOptions })
      onClose()
      navigate(`/trips/${id}`, {
        state: {
          note: tr(
            'A new trip from {0}: {1}, {2}, all estimated. Add the dates when you know them.',
            detail.trip.name,
            plural(places, 'place'),
            plural(lines, 'line'),
          ),
        },
      })
    }, setError)
  }

  return (
    <>
      <div className="trip-menu__scrim" aria-hidden="true" onClick={onClose} />
      <div className="copy-ai" role="dialog" aria-modal="true" aria-labelledby="again-title">
        <SketchBox tape="mustard" className="copy-ai__sheet" seed={61}>
          <button type="button" className="copy-ai__close" aria-label={tr('Close')} onClick={onClose}>
            ✕
          </button>
          <h2 id="again-title" className="copy-ai__title">
            {tr('A new trip from this one')}
          </h2>
          <p className="copy-ai__lead">
            {tr('Same places and lines, ready to plan again. Nothing changes in')} {detail.trip.name}.
          </p>
          <label className="copy-ai__label" htmlFor="again-name">
            {tr('Name')}
          </label>
          <input
            id="again-name"
            className="field__input again__name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {others.length > 0 && (
            <>
              <p className="copy-ai__label" id="again-who">
                {tr('Who comes')}
              </p>
              <div className="chips" role="group" aria-labelledby="again-who">
                {me && (
                  <button type="button" className="chip" aria-pressed="true" disabled>
                    {me.name} {tr('· you')}
                  </button>
                )}
                {others.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="chip"
                    aria-pressed={coming.includes(t.id)}
                    onClick={() => setComing((c) => (c.includes(t.id) ? c.filter((x) => x !== t.id) : [...c, t.id]))}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <Switch
            label={tr('The options you compared')}
            hint={tr('off: only what you chose')}
            on={allOptions}
            onChange={setAllOptions}
          />
          <div className="again__keeps">
            <p>
              <b>{tr('Comes along')}</b>
              {tr(
                'places, nights, the route, lines and their days, prices, notes, links, To try, daily estimates, rooms',
              )}
            </p>
            <p>
              <b>{tr('Starts fresh')}</b>
              {tr('dates, bookings and payments (all back to estimated), who paid, the invitations')}
            </p>
          </div>
          {error && <p className="field__error">{error}</p>}
          <button
            type="button"
            className="button button--primary button--wide"
            disabled={busy}
            onClick={() => void start()}
          >
            {busy ? tr('Starting it…') : tr('Start the new trip')}
          </button>
        </SketchBox>
      </div>
    </>
  )
}
