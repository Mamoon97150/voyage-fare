import { tr } from '../../lib/i18n'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { FormMessage } from '../AuthForm'
import { SketchBox } from '../Sketch'
import { leaveTrip, deleteTrip, type TripDetail } from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'

/** Only the person who created the trip can delete it; it asks once and says what goes. */
export function DeleteTrip({ detail, owner }: { detail: TripDetail; owner: boolean }) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const { busy, run } = useSaving()
  const [error, setError] = useState<string>()
  const name = detail.trip.name

  async function remove() {
    setError(undefined)
    await run(async () => {
      await deleteTrip(detail.trip.id)
      navigate('/trips', { replace: true })
    }, setError)
  }

  return (
    <SketchBox weight="light" dashed className="form__sheet settings__danger" seed={74}>
      <h2 className="sheet-title">{tr('Delete the trip')}</h2>
      {!owner ? (
        <p className="field__hint">{tr('Only the person who created this trip can delete it.')}</p>
      ) : confirming ? (
        <div className="confirm-delete">
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <p className="field__hint">
            {tr('Everything in')} {name} {tr('goes: places, items, tickets, for everyone on it. This can’t be undone.')}
          </p>
          <div className="add-item__actions">
            <button type="button" className="button button--quiet" onClick={() => setConfirming(false)} disabled={busy}>
              {tr('Keep it')}
            </button>
            <button type="button" className="button button--danger" onClick={remove} disabled={busy}>
              {busy ? tr('Deleting…') : tr('Yes, delete {0}', name)}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-button add-item__delete" onClick={() => setConfirming(true)}>
          {tr('Delete')} {name}
        </button>
      )}
    </SketchBox>
  )
}

/** For someone invited: leave the trip, and go back to being a name on the notebook. */
export function LeaveTrip({ detail }: { detail: TripDetail }) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const { busy, run } = useSaving()
  const [error, setError] = useState<string>()

  async function leave() {
    setError(undefined)
    await run(async () => {
      await leaveTrip(detail.trip.id)
      navigate('/trips', { replace: true })
    }, setError)
  }

  return (
    <SketchBox weight="light" dashed className="form__sheet settings__danger" seed={75}>
      <h2 className="sheet-title">{tr('Leave the trip')}</h2>
      {confirming ? (
        <div className="confirm-delete">
          {error && <FormMessage tone="error">{error}</FormMessage>}
          <p className="field__hint">
            {tr('You won’t see')} {detail.trip.name}{' '}
            {tr(
              'any more. You stay a name on the trip: your share and what you paid don’t change. To come back, ask for a new link.',
            )}
          </p>
          <div className="add-item__actions">
            <button type="button" className="button button--quiet" onClick={() => setConfirming(false)} disabled={busy}>
              {tr('Stay')}
            </button>
            <button type="button" className="button button--danger" onClick={leave} disabled={busy}>
              {busy ? tr('Leaving…') : tr('Yes, leave the trip')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link-button add-item__delete" onClick={() => setConfirming(true)}>
          {tr('Leave')} {detail.trip.name}
        </button>
      )}
    </SketchBox>
  )
}
