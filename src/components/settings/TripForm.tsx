import { tr } from '../../lib/i18n'
import { useState, type FormEvent } from 'react'
import { FormMessage } from '../AuthForm'
import { CityField } from '../CityField'
import { SketchBox } from '../Sketch'
import { amountForInput } from '../../lib/money'
import type { CityValue } from '../../lib/places'
import { updateTrip, type TripDetail } from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'
import { checkNameAndDates, checkTarget } from '../../lib/tripFields'

/** Name, dates, leaving from, and the target: one form, one Save. */
export function TripForm({ detail, onSaved }: { detail: TripDetail; onSaved: () => void }) {
  const { trip } = detail
  const [name, setName] = useState(trip.name)
  const [noDates, setNoDates] = useState(!trip.start_date)
  const [start, setStart] = useState(trip.start_date ?? '')
  const [end, setEnd] = useState(trip.end_date ?? '')
  const [home, setHome] = useState<CityValue>({
    name: trip.home_city ?? '',
    country: null,
    latitude: trip.home_latitude,
    longitude: trip.home_longitude,
  })
  const [target, setTarget] = useState(amountForInput(trip.target_amount))
  const [scope, setScope] = useState<'per_person' | 'total'>(trip.target_scope === 'total' ? 'total' : 'per_person')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string }>()
  const { busy, run } = useSaving()

  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage(undefined)
    const { amount, error: targetError } = checkTarget(target)
    const found: Record<string, string> = { ...checkNameAndDates({ name, noDates, start, end }) }
    if (targetError) found.target = targetError
    setErrors(found)
    if (Object.keys(found).length) return
    await run(
      async () => {
        await updateTrip(trip.id, {
          name: name.trim(),
          startDate: noDates ? null : start,
          endDate: noDates ? null : end,
          homeCity: home.name.trim() || null,
          homeLatitude: home.name.trim() ? home.latitude : null,
          homeLongitude: home.name.trim() ? home.longitude : null,
          targetAmount: amount,
          targetScope: scope,
        })
        setMessage({ tone: 'info', text: tr('Saved.') })
        onSaved()
      },
      (message) => {
        setMessage({ tone: 'error', text: message })
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="settings__form">
      <SketchBox weight="light" className="form__sheet" seed={71}>
        <h2 className="sheet-title">{tr('The trip')}</h2>
        <div className={`field${errors.name ? ' field--error' : ''}`}>
          <label htmlFor="settings-name" className="field__label">
            {tr('Name')}
          </label>
          <input
            id="settings-name"
            className="field__input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'settings-name-error' : undefined}
          />
          {errors.name && (
            <p id="settings-name-error" className="field__error">
              {errors.name}
            </p>
          )}
        </div>
        <fieldset className={`dates${errors.dates ? ' field--error' : ''}`}>
          <legend className="field__label">{tr('Dates')}</legend>
          {!noDates && (
            <div className="row2">
              <label className="field">
                <span className="field__hint">{tr('From')}</span>
                <input type="date" className="field__input" value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
              <label className="field">
                <span className="field__hint">{tr('To')}</span>
                <input
                  type="date"
                  className="field__input"
                  value={end}
                  min={start || undefined}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={noDates} onChange={(e) => setNoDates(e.target.checked)} />
            {tr('Dates not decided yet')}
          </label>
          {errors.dates && <p className="field__error">{errors.dates}</p>}
        </fieldset>
        <CityField
          id="settings-home"
          label={tr('Leaving from')}
          value={home}
          onChange={setHome}
          placeholder={tr('St Martin')}
          hint={tr('Where the trip starts and ends.')}
        />
      </SketchBox>

      <SketchBox weight="light" className="form__sheet" seed={72}>
        <h2 className="sheet-title">{tr('Budget')}</h2>
        <div className={`field${errors.target ? ' field--error' : ''}`}>
          <label htmlFor="settings-target" className="field__label">
            {tr('Target')}
          </label>
          <div className="field__box">
            <input
              id="settings-target"
              className="field__input num"
              inputMode="decimal"
              placeholder={tr('No target')}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-invalid={errors.target ? true : undefined}
              aria-describedby={errors.target ? 'settings-target-error' : undefined}
            />
            <span className="field__unit">{trip.currency}</span>
          </div>
          {errors.target && (
            <p id="settings-target-error" className="field__error">
              {errors.target}
            </p>
          )}
          <div className="switch" role="radiogroup" aria-label={tr('Target for')}>
            <button
              type="button"
              role="radio"
              aria-checked={scope === 'per_person'}
              onClick={() => setScope('per_person')}
            >
              {tr('Per person')}
            </button>
            <button type="button" role="radio" aria-checked={scope === 'total'} onClick={() => setScope('total')}>
              {tr('Whole trip')}
            </button>
          </div>
        </div>
      </SketchBox>

      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <button
        type="submit"
        className="button button--primary button--wide"
        disabled={busy}
        aria-busy={busy || undefined}
      >
        {busy ? tr('Saving…') : tr('Save the trip')}
      </button>
    </form>
  )
}
