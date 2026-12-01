import { count } from '../lib/stats'
import { tr } from '../lib/i18n'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { FormMessage } from '../components/AuthForm'
import { CityField } from '../components/CityField'
import { emptyCity, type CityValue } from '../lib/places'
import { SketchBox } from '../components/Sketch'
import { useAuth } from '../lib/authContext'
import { createTrip, groupByPosition } from '../lib/trips'
import { joinNames } from '../lib/moneyPages'
import { parseAmount } from '../lib/money'
import { CURRENCIES, currencyLabel } from '../lib/tripText'
import { useSaving } from '../lib/useSaving'
import { checkNameAndDates, checkTarget } from '../lib/tripFields'

type Step = 1 | 2 | 3

/** Mockup 7: three short steps. Only the name is required; everything else can be set later. */
export function NewTrip() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const me = (session?.user.user_metadata?.first_name as string | undefined) ?? tr('Me')

  const [step, setStep] = useState<Step>(1)
  const [name, setName] = useState('')
  const [home, setHome] = useState<CityValue>(emptyCity)
  const [noDates, setNoDates] = useState(true)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [others, setOthers] = useState<string[]>([''])
  const [currency, setCurrency] = useState('EUR')
  const [target, setTarget] = useState('')
  const [scope, setScope] = useState<'per_person' | 'total'>('per_person')
  // Who pays together (build 10): groups by position in the list (0 = you), 3+ travellers only.
  const [groups, setGroups] = useState<number[][]>([])
  const [building, setBuilding] = useState<number[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string>()
  const { busy, run } = useSaving()

  function checkStep1() {
    const found = checkNameAndDates({ name, noDates, start, end })
    setErrors(found)
    return Object.keys(found).length === 0
  }

  function targetOk() {
    const { error } = checkTarget(target)
    if (error) setErrors({ target: error })
    return !error
  }

  async function create(withTarget: boolean) {
    setFormError(undefined)
    if (withTarget && !targetOk()) return
    await run(async () => {
      const amount = withTarget && target.trim() ? parseAmount(target) : null
      const id = await createTrip({
        name: name.trim(),
        me,
        travellers: others.map((o) => o.trim()).filter(Boolean),
        startDate: noDates ? null : start,
        endDate: noDates ? null : end,
        homeCity: home.name.trim() || null,
        homeLatitude: home.latitude,
        homeLongitude: home.longitude,
        currency,
        targetAmount: amount,
        targetScope: scope,
      })
      count('trip_created', { from: 'blank' })
      const all = [...groups, building].filter((g) => g.length >= 2)
      // The trip exists either way: a group that fails can be set again in Trip settings.
      if (all.length) await groupByPosition(id, all).catch(() => undefined)
      navigate(`/trips/${id}`, { replace: true })
    }, setFormError)
  }

  function next(event: FormEvent) {
    event.preventDefault()
    if (step === 1 && checkStep1()) setStep(2)
    else if (step === 2) setStep(3)
    else if (step === 3) void create(true)
  }

  return (
    <div className="screen">
      <header className="screen__top">
        {step === 1 ? (
          <Link to="/trips" className="round-button" aria-label={tr('Cancel')}>
            ✕
          </Link>
        ) : (
          <button
            type="button"
            className="round-button"
            aria-label={tr('Back')}
            onClick={() => setStep((s) => (s - 1) as Step)}
          >
            ‹
          </button>
        )}
        <span className="screen__title">{tr('New trip')}</span>
        <span className="steps" aria-label={tr('Step {0} of 3', step)}>
          <b>{step}</b> {tr('of 3')}
        </span>
      </header>
      <div className="stepbar" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <i key={n} className={n <= step ? 'on' : undefined} />
        ))}
      </div>

      <form onSubmit={next} noValidate className="screen__body">
        {step === 1 && (
          <>
            <SketchBox weight="light" className="import-card" seed={51}>
              <p className="import__kicker">{tr('Already planned it with your AI?')}</p>
              <h2 className="import-card__title">{tr('Bring it from my AI')}</h2>
              <p className="import-card__lead">
                {tr(
                  'Claude, ChatGPT, Gemini… Your AI writes the trip in our format, you paste it here: places, nights, hotels and ideas, with their prices.',
                )}
              </p>
              <Link to="/trips/import" className="button button--quiet button--wide">
                {tr('Bring it from my AI')}
              </Link>
            </SketchBox>
            <p className="hand import-card__or">{tr('or start from a blank page')}</p>
            <h1 className="screen__lead">{tr('Where are you going?')}</h1>
            <SketchBox tape="mustard" className="form__sheet" seed={11}>
              <div className={`field${errors.name ? ' field--error' : ''}`}>
                <label htmlFor="trip-name" className="field__label">
                  {tr('Trip name')}
                </label>
                <input
                  id="trip-name"
                  className="field__input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr('Colombia with my sisters')}
                  autoFocus
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? 'trip-name-error' : undefined}
                />
                {errors.name && (
                  <p id="trip-name-error" className="field__error">
                    {errors.name}
                  </p>
                )}
              </div>
              <CityField
                id="home-city"
                label={tr('Leaving from')}
                value={home}
                onChange={setHome}
                placeholder={tr('St Martin')}
                hint={tr('Where the trip starts and ends. Draws the route on the map.')}
              />
              <fieldset
                className={`dates${errors.dates ? ' field--error' : ''}`}
                aria-describedby={errors.dates ? 'dates-error' : undefined}
              >
                <legend className="field__label">{tr('Dates')}</legend>
                {!noDates && (
                  <div className="row2">
                    <label className="field">
                      <span className="field__hint">{tr('From')}</span>
                      <input
                        type="date"
                        className="field__input"
                        value={start}
                        onChange={(e) => setStart(e.target.value)}
                      />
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
                {errors.dates && (
                  <p id="dates-error" className="field__error">
                    {errors.dates}
                  </p>
                )}
              </fieldset>
            </SketchBox>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="screen__lead">{tr('Who’s coming?')}</h1>
            <p className="screen__intro">{tr('Names only. No account needed: each person gets their own share.')}</p>
            <SketchBox tape="green" className="form__sheet" seed={12}>
              <ul className="people">
                <li>
                  <span className="avatar avatar--me">{me.slice(0, 1).toUpperCase()}</span>
                  <span className="people__name">
                    <b>{me}</b>
                    <small>{tr('You')}</small>
                  </span>
                </li>
                {others.map((other, i) => (
                  <li key={i}>
                    <span className="avatar">{other.trim().slice(0, 1).toUpperCase() || '?'}</span>
                    <input
                      className="field__input people__input"
                      aria-label={tr('Traveller {0}', i + 2)}
                      placeholder={tr('Name')}
                      value={other}
                      autoFocus={i === others.length - 1 && i > 0}
                      onChange={(e) => setOthers((list) => list.map((o, j) => (j === i ? e.target.value : o)))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          if (other.trim()) setOthers((list) => [...list, ''])
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="people__remove"
                      aria-label={tr('Remove {0}', other.trim() || tr('this traveller'))}
                      onClick={() => setOthers((list) => (list.length > 1 ? list.filter((_, j) => j !== i) : ['']))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="add-row" onClick={() => setOthers((list) => [...list, ''])}>
                <span className="add-row__plus" aria-hidden="true">
                  +
                </span>
                {tr('Add a traveller')}
              </button>
            </SketchBox>
            <PayTogether
              names={[me, ...others.map((o) => o.trim()).filter(Boolean)]}
              groups={groups}
              building={building}
              setGroups={setGroups}
              setBuilding={setBuilding}
            />
            <p className="screen__note">{tr('You can invite them to edit the trip later, from its settings.')}</p>
            <button
              type="button"
              className="link-button screen__skip"
              onClick={() => {
                setOthers([''])
                setStep(3)
              }}
            >
              {tr('It’s just me')}
            </button>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="screen__lead">{tr('What’s the budget?')}</h1>
            <p className="screen__intro">
              {tr('A target helps you see when you go over. You can change it any time.')}
            </p>
            <SketchBox tape="mustard" className="form__sheet" seed={13}>
              <div className="field">
                <label htmlFor="currency" className="field__label">
                  {tr('Main currency')}
                </label>
                <select
                  id="currency"
                  className="field__input"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  aria-describedby="currency-hint"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {currencyLabel(c)}
                    </option>
                  ))}
                </select>
                <p id="currency-hint" className="field__hint">
                  {tr(
                    'Totals and who-owes-whom are in this currency. Prices in pesos or dollars are converted. You can change it until the first payment.',
                  )}
                </p>
              </div>
              <div className={`field${errors.target ? ' field--error' : ''}`}>
                <label htmlFor="target" className="field__label">
                  {tr('Target')}
                </label>
                <div className="field__box">
                  <input
                    id="target"
                    className="field__input num"
                    inputMode="decimal"
                    placeholder="2 500"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    aria-invalid={errors.target ? true : undefined}
                    aria-describedby={errors.target ? 'target-error' : undefined}
                  />
                  <span className="field__unit">{currency}</span>
                </div>
                {errors.target && (
                  <p id="target-error" className="field__error">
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
          </>
        )}

        {formError && <FormMessage tone="error">{formError}</FormMessage>}

        <button
          type="submit"
          className="button button--primary button--wide"
          disabled={busy}
          aria-busy={busy || undefined}
        >
          {step < 3 ? tr('Next') : busy ? tr('Creating the trip…') : tr('Create the trip')}
        </button>
        {step === 3 && (
          <button type="button" className="link-button screen__skip" disabled={busy} onClick={() => void create(false)}>
            {tr('No target for now')}
          </button>
        )}
      </form>
    </div>
  )
}

/** "Anyone paying together?" (mockup money-v6 screen 2): only with 3+ travellers; skipping is fine. */
function PayTogether({
  names,
  groups,
  building,
  setGroups,
  setBuilding,
}: {
  names: string[]
  groups: number[][]
  building: number[]
  setGroups: (g: number[][]) => void
  setBuilding: (b: number[]) => void
}) {
  if (names.length < 3) return null
  const taken = (i: number) => groups.some((g) => g.includes(i))
  const label = (g: number[]) => joinNames(g.map((i) => (i === 0 ? `${names[0]} (you)` : names[i])))
  const toggle = (i: number) => setBuilding(building.includes(i) ? building.filter((x) => x !== i) : [...building, i])
  return (
    <SketchBox className="form__sheet pay-together" seed={13}>
      <h2 className="sheet-title">{tr('Anyone paying together?')}</h2>
      <p className="hand-note">{tr('a couple, a family… they’ll settle up as one')}</p>
      {groups.map((g, k) => (
        <p key={k} className="pay-together__done">
          {label(g)} {tr('pay together')}{' '}
          <button type="button" className="link-button" onClick={() => setGroups(groups.filter((_, j) => j !== k))}>
            {tr('Undo')}
          </button>
        </p>
      ))}
      <div className="pay-groups__picker">
        {names.map((n, i) =>
          taken(i) ? null : (
            <label key={i} className="pay-groups__check">
              <input type="checkbox" checked={building.includes(i)} onChange={() => toggle(i)} />
              <span className={`avatar${i === 0 ? ' avatar--me' : ''}`} aria-hidden="true">
                {n.slice(0, 1).toUpperCase()}
              </span>
              <span>{i === 0 ? tr('{0} (you)', n) : n}</span>
            </label>
          ),
        )}
      </div>
      {building.length >= 2 && (
        <>
          <p className="field__hint">
            {label(building)} {tr('will pay together')}
          </p>
          <button
            type="button"
            className="add-row"
            onClick={() => {
              setGroups([...groups, building])
              setBuilding([])
            }}
          >
            <span className="add-row__plus" aria-hidden="true">
              +
            </span>
            {tr('Add another group')}
          </button>
        </>
      )}
    </SketchBox>
  )
}
