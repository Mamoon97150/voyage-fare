import { useState } from 'react'
import { useAuth } from '../../lib/authContext'
import { useDemo } from '../../lib/demo'
import { tr } from '../../lib/i18n'
import { FeedbackSheet, FeedbackThanks } from '../FeedbackSheet'

/**
 * "Something off? Send feedback", at the bottom of each trip page (1 Dec): sent from there, the
 * message says the page with the problem. Not in the demo or a shared link: they have no account.
 */
export function TripFeedback({ tripName }: { tripName: string }) {
  const demo = useDemo()
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const [thanks, setThanks] = useState(false)
  if (demo || !session) return null
  return (
    <>
      <p className="trip-feedback">
        {tr('Something off?')}{' '}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setThanks(false)
            setOpen(true)
          }}
        >
          {tr('Send feedback')}
        </button>
      </p>
      {open && (
        <FeedbackSheet
          tripName={tripName}
          onClose={() => setOpen(false)}
          onSent={() => {
            setOpen(false)
            setThanks(true)
          }}
        />
      )}
      {thanks && <FeedbackThanks onDone={() => setThanks(false)} />}
    </>
  )
}
