import { tr } from '../lib/i18n'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '../lib/authContext'
import { deviceOf, pageOf } from '../lib/feedback'
import { sendFeedback, type FeedbackKind } from '../lib/trips'
import { useSaving } from '../lib/useSaving'
import { FormMessage } from './AuthForm'
import { SketchBox } from './Sketch'

/*
 * "Send feedback" (build 8, mockup feedback-admin-v5): a sheet instead of the email app. What
 * kind, the message, what goes with it (the page, the phone), and whether we may write back.
 */

const KINDS: [FeedbackKind, string][] = [
  ['broken', tr('Something’s broken')],
  ['unclear', tr('Something’s unclear')],
  ['idea', tr('An idea')],
  ['love', tr('I love it')],
]

export function FeedbackSheet({
  tripName = null,
  onClose,
  onSent,
}: {
  /** The trip the page is about, when there is one. */
  tripName?: string | null
  onClose: () => void
  onSent: () => void
}) {
  const { session } = useAuth()
  const location = useLocation()
  const [kind, setKind] = useState<FeedbackKind | null>(null)
  const [message, setMessage] = useState('')
  const [canReply, setCanReply] = useState(true)
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const page = pageOf(location.pathname, tripName)
  const device = deviceOf(navigator.userAgent)
  const email = session?.user.email

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  async function send() {
    if (!kind) return setError(tr('What kind of message is it?'))
    if (!message.trim()) return setError(tr('Write a few words first.'))
    setError(undefined)
    await run(async () => {
      await sendFeedback({ kind, message, page, device, canReply })
      onSent()
    }, setError)
  }

  return (
    <>
      <div className="trip-menu__scrim" aria-hidden="true" onClick={onClose} />
      <div className="copy-ai" role="dialog" aria-modal="true" aria-labelledby="feedback-title">
        <SketchBox tape="mustard" className="copy-ai__sheet" seed={81}>
          <button type="button" className="copy-ai__close" aria-label={tr('Close')} onClick={onClose}>
            ✕
          </button>
          <h2 id="feedback-title" className="copy-ai__title">
            {tr('Send feedback')}
          </h2>
          <p className="copy-ai__lead">{tr('Something broken, unclear, or an idea? Djamina reads every message.')}</p>
          <div className="chips" role="radiogroup" aria-label={tr('What kind')}>
            {KINDS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="radio"
                className="chip"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="visually-hidden" htmlFor="feedback-message">
            {tr('Your message')}
          </label>
          <textarea
            id="feedback-message"
            className="field__input feedback__message"
            placeholder={tr('What happened, or what would help?')}
            maxLength={4000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <p className="feedback__attached">
            {tr('Sent with it: the page you’re on (')}
            <b>{page}</b>
            {tr('), your phone and browser (')}
            {device}
            {tr('). Nothing else.')}
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={canReply}
            className="copy-ai__switch"
            onClick={() => setCanReply(!canReply)}
          >
            <span>
              {tr('You can write back to me')}
              <small>{email ? tr('at {0}', email) : tr('by email')}</small>
            </span>
            <span className={`toggle-pill${canReply ? ' toggle-pill--on' : ''}`} aria-hidden="true" />
          </button>
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <button
            type="button"
            className="button button--primary button--wide feedback__send"
            disabled={busy}
            onClick={() => void send()}
          >
            {busy ? tr('Sending…') : tr('Send')}
          </button>
        </SketchBox>
      </div>
    </>
  )
}

/** Once it's sent: a thank-you note, gone after a few seconds. */
export function FeedbackThanks({ onDone }: { onDone: () => void }) {
  const { session } = useAuth()
  const firstName = (session?.user.user_metadata?.first_name as string | undefined) ?? ''
  useEffect(() => {
    const t = setTimeout(onDone, 6000)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <div className="copied-note" role="status">
      <b>
        {tr('Thank you')}
        {firstName ? `, ${firstName}` : ''}!
      </b>
      <p>{tr('It’s with Djamina. If you said she can, she’ll write back to you by email.')}</p>
    </div>
  )
}
