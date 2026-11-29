import { tr } from '../../lib/i18n'
import { useState, type FormEvent } from 'react'
import { mealsLeft, nearOf } from '../../lib/itemDetails'
import { momentName, momentsOn } from '../../lib/moments'
import { emptyCity, rememberedSpots, searchSpots, type CityValue } from '../../lib/places'
import { MEALS } from '../../lib/toTry'
import { addItem, addMoment, addToMoment, setItemPlace, type Meal, type Place, type TripDetail } from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'
import { dayLabel } from '../../lib/tripView'
import { FormMessage } from '../AuthForm'
import { CityField } from '../CityField'
import { FormActions } from '../FormActions'
import { FormTitle } from './ItemForm'

type Props = {
  detail: TripDetail
  place: Place
  day: number
  onAdded: () => void
  onCancel: () => void
  /** "Price, time and more": the full form, with the name already typed. */
  onMore?: (name: string) => void
}

/** Whole sentences: French says « au déjeuner ». */
const ADD_TO = { breakfast: tr('Add to breakfast'), lunch: tr('Add to lunch'), dinner: tr('Add to dinner') }

const pinned = (at: CityValue) => at.latitude !== null || Boolean(at.googleId)

function Chips<T extends string>({
  label,
  value,
  choices,
  onPick,
}: {
  label: string
  value: T
  choices: readonly (readonly [T, string])[]
  onPick: (v: T) => void
}) {
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="when-chips" role="radiogroup" aria-label={label}>
        {choices.map(([k, word]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={value === k}
            className="chip chip--pick"
            onClick={() => onPick(k)}
          >
            {word}
          </button>
        ))}
      </div>
    </div>
  )
}

function Spot({
  id,
  label,
  placeholder,
  place,
  value,
  error,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  place: Place
  value: CityValue
  error?: string
  onChange: (v: CityValue) => void
}) {
  const near = nearOf(place)
  return (
    <CityField
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      error={error}
      autoFocus
      naming
      search={(q, signal) => searchSpots(q, near, signal)}
      known={(q) => rememberedSpots(q, near)}
      google={{ near }}
      readLinks
      looking={tr('looking for it nearby…')}
    />
  )
}

/** "What we do" on a day (days-v7): a place from the list is picked; your own words: it asks once. */
export function WhatWeDo({ detail, place, day, onAdded, onCancel, onMore }: Props) {
  const [at, setAt] = useState<CityValue>(emptyCity)
  const [what, setWhat] = useState<'moment' | 'thing' | null>(null)
  const [into, setInto] = useState('')
  const [error, setError] = useState<{ name?: string; form?: string }>({})
  const { busy, run } = useSaving()
  const moments = momentsOn(detail, place.id, day).filter(({ moment }) => moment.kind === 'fill')
  const isPlace = pinned(at)
  const moment = !isPlace && what === 'moment'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const name = at.name.trim()
    if (!name) return setError({ name: tr('Give it a name.') })
    if (!isPlace && !what) return setError({ form: tr('Is it a moment to fill, or one thing to do?') })
    setError({})
    await run(
      async () => {
        if (moment) await addMoment({ placeId: place.id, day, name })
        else {
          const id = into
            ? await addToMoment({ momentId: into, kind: 'activity', name, amount: null, pick: true })
            : await addItem({
                tripId: detail.trip.id,
                placeId: place.id,
                kind: 'activity',
                name,
                dayNumber: day,
                endDayNumber: null,
                amount: null,
              })
          if (isPlace) await setItemPlace(id, { ...at, name })
        }
        onAdded()
      },
      (form) => setError({ form }),
    )
  }

  return (
    <form className="add-item" noValidate onSubmit={(e) => void submit(e)}>
      <FormTitle title={tr('What we do')} note={dayLabel(day, detail.trip.start_date)} />
      {error.form && <FormMessage tone="error">{error.form}</FormMessage>}
      <Spot
        id={`do-${place.id}-${day}`}
        label={tr('A place, or your own words')}
        placeholder={tr('Morning in {0}', place.name)}
        place={place}
        value={at}
        error={error.name}
        onChange={setAt}
      />
      {!isPlace && at.name.trim().length > 1 && (
        <div className="what-is-it" role="radiogroup" aria-label={tr('What is it?')}>
          <span className="field__label">{tr('What is it?')}</span>
          {(
            [
              ['moment', tr('A moment to fill'), tr('add ideas in Compare, pick several')],
              ['thing', tr('One thing to do'), tr('it’s picked straight away')],
            ] as const
          ).map(([k, title, note]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={what === k}
              className="what-is-it__choice"
              onClick={() => setWhat(k)}
            >
              <b>{title}</b>
              <small>{note}</small>
            </button>
          ))}
        </div>
      )}
      {!moment && moments.length > 0 && (
        <Chips
          label={tr('In')}
          value={into}
          choices={[['', tr('By itself')], ...moments.map(({ moment: m }) => [m.id, momentName(m)] as const)]}
          onPick={setInto}
        />
      )}
      {!moment && onMore && (
        <button type="button" className="link-button" onClick={() => onMore(at.name)}>
          {tr('Price, time and more')}
        </button>
      )}
      <FormActions
        busy={busy}
        submitLabel={moment ? tr('Add the moment') : tr('Add to Day {0}', day)}
        onCancel={onCancel}
      />
    </form>
  )
}

/** "Where we eat" on a day: which meal, then where; or just the meal, to fill in Compare. */
export function WhereWeEat({ detail, place, day, onAdded, onCancel, onMore }: Props) {
  // A meal that has its place (or a line of that meal) isn't offered again.
  const left = mealsLeft(detail.items, place.id, day)
  const [meal, setMeal] = useState<Meal | 'other'>(left[0] ?? 'other')
  const [at, setAt] = useState<CityValue>(emptyCity)
  const [error, setError] = useState<{ name?: string; form?: string }>({})
  const { busy, run } = useSaving()
  const mealWord = MEALS.find(([k]) => k === meal)?.[1].toLowerCase()

  async function save(withPlace: boolean) {
    const name = at.name.trim()
    if (withPlace && !name) return setError({ name: tr('Give it a name.') })
    setError({})
    await run(
      async () => {
        const momentId = meal === 'other' ? null : await addMoment({ placeId: place.id, day, meal })
        if (withPlace) {
          const id = momentId
            ? await addToMoment({ momentId, kind: 'restaurant', name, amount: null, pick: true })
            : await addItem({
                tripId: detail.trip.id,
                placeId: place.id,
                kind: 'restaurant',
                name,
                dayNumber: day,
                endDayNumber: null,
                amount: null,
              })
          if (pinned(at)) await setItemPlace(id, { ...at, name })
        }
        onAdded()
      },
      (form) => setError({ form }),
    )
  }

  return (
    <form
      className="add-item"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void save(true)
      }}
    >
      <FormTitle title={tr('Where we eat')} note={dayLabel(day, detail.trip.start_date)} />
      {error.form && <FormMessage tone="error">{error.form}</FormMessage>}
      <Chips
        label={tr('Which meal')}
        value={meal}
        choices={[...MEALS.filter(([k]) => left.includes(k)), ['other', tr('Other')] as const]}
        onPick={setMeal}
      />
      <Spot
        id={`eat-${place.id}-${day}`}
        label={tr('Where')}
        placeholder={tr('La Cevichería')}
        place={place}
        value={at}
        error={error.name}
        onChange={setAt}
      />
      <div className="quick-add__links">
        {mealWord && (
          <button type="button" className="link-button" disabled={busy} onClick={() => void save(false)}>
            {tr('I don’t know yet: just add the meal')}
          </button>
        )}
        {onMore && (
          <button type="button" className="link-button" onClick={() => onMore(at.name)}>
            {tr('Price, time and more')}
          </button>
        )}
      </div>
      <FormActions
        busy={busy}
        submitLabel={meal !== 'other' ? ADD_TO[meal] : tr('Add to Day {0}', day)}
        onCancel={onCancel}
      />
    </form>
  )
}
