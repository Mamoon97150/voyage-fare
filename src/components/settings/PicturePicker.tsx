import { tr } from '../../lib/i18n'
import { useState } from 'react'
import { FormMessage } from '../AuthForm'
import { SketchBox } from '../Sketch'
import { TripPicture } from '../TripPicture'
import { PICTURES, pictureOf, tripPicture } from '../../lib/pictures'
import { setTripPicture, type TripDetail } from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'

/** Trip settings → Picture: the app picks one from the places; any of the forty instead. */
export function PicturePicker({ detail, onChanged }: { detail: TripDetail; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const picked = PICTURES.some((p) => p.name === detail.trip.picture)
  const shown = tripPicture(detail.trip, detail.places)

  const pick = (name: string | null) =>
    run(async () => {
      setError(undefined)
      await setTripPicture(detail.trip.id, name)
      setOpen(false)
      onChanged()
    }, setError)

  return (
    <SketchBox weight="light" className="form__sheet picture-picker" seed={79}>
      <h2 className="sheet-title">{tr('Picture')}</h2>
      {shown && <TripPicture name={shown} />}
      <p className="field__hint">
        {picked
          ? tr('You picked it.')
          : shown
            ? tr('Picked from your places.')
            : tr('Add a place and the app picks one, or pick it yourself.')}
      </p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {open ? (
        <>
          <div className="picture-picker__grid" role="radiogroup" aria-label={tr('The picture of the trip')}>
            {PICTURES.map((p) => (
              <button
                key={p.name}
                type="button"
                role="radio"
                aria-checked={shown === p.name}
                className="picture-picker__one"
                disabled={busy}
                onClick={() => void pick(p.name)}
              >
                <TripPicture name={p.name} small />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
          <button type="button" className="button button--quiet" onClick={() => setOpen(false)}>
            {tr('Keep this one')}
          </button>
        </>
      ) : (
        <button type="button" className="button button--quiet" onClick={() => setOpen(true)}>
          {tr('Change the picture')}
        </button>
      )}
      {picked && pictureOf(detail.places) !== detail.trip.picture && (
        <button type="button" className="link-button" disabled={busy} onClick={() => void pick(null)}>
          {tr('Pick it from the places')}
        </button>
      )}
    </SketchBox>
  )
}
