import { tr } from '../../lib/i18n'
import { Fragment, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { isReadOnly, tripBase } from '../../lib/demo'
import { nearOf } from '../../lib/itemDetails'
import { daySections, momentDays, type DaySection, momentName } from '../../lib/moments'
import { formatWhole, parseAmount } from '../../lib/money'
import { isCovered, optionCount } from '../../lib/options'
import { emptyCity, rememberedSpots, searchSpots, type CityValue } from '../../lib/places'
import { isToTry, placeDays } from '../../lib/toTry'
import { dayLabel, itemTitle } from '../../lib/tripView'
import {
  addToMoment,
  pickInMoment,
  putInMoment,
  setItemPlace,
  setRestaurantDay,
  unpickItem,
  type Item,
  type Moment,
  type Place,
  type TripDetail,
} from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'
import { FormMessage } from '../AuthForm'
import { CityField } from '../CityField'
import { FormActions } from '../FormActions'
import { DeleteLine } from '../trip/DeleteLine'
import { WhatWeDo, WhereWeEat } from '../trip/QuickAdd'
import { SourceBadge, ToTryForm } from '../trip/ToTry'

/*
 * Compare's Days (mockup days-v7, 28 Nov): what we could do and eat, day by day. Squares: pick
 * several. Circles: pick one. What's picked shows on the trip page and counts in the budget.
 */
type Ctx = {
  detail: TripDetail
  place: Place
  days: number[]
  readOnly: boolean
  /** A line with several options: its providers, side by side. */
  decision: (item: Item) => ReactNode
  onChanged: () => void
}

const onDay = (i: Item, placeId: string, day: number) =>
  i.place_id === placeId &&
  (i.kind === 'activity' || i.kind === 'restaurant') &&
  i.day_number === day &&
  i.status !== 'dropped'

export function DaysPage({
  startDay,
  wide,
  ...rest
}: Omit<Ctx, 'days' | 'readOnly'> & { startDay: number | null; wide: boolean }) {
  const { detail, place } = rest
  const days = [...new Set([...placeDays(detail, place), ...momentDays(detail, place.id), ...extraDays(detail, place)])]
  days.sort((a, b) => a - b)
  const ctx: Ctx = { ...rest, days, readOnly: isReadOnly(detail) }
  const [shown, setShown] = useState<number | 'none'>(
    startDay && days.includes(startDay) ? startDay : (days[0] ?? 'none'),
  )

  if (wide)
    return (
      <div className="days-wide">
        <div className="days-wide__days">
          {days.map((d) => (
            <section key={d} className="days-wide__day" aria-label={dayLabel(d, detail.trip.start_date)}>
              <h3 className="days-wide__title">{dayLabel(d, detail.trip.start_date)}</h3>
              <Day ctx={ctx} day={d} />
            </section>
          ))}
        </div>
        <section className="days-wide__none" aria-label={tr('No day yet')}>
          <h3 className="days-wide__title">{tr('No day yet')}</h3>
          <NoDay ctx={ctx} />
        </section>
      </div>
    )
  return (
    <>
      <div className="when-chips days-chips" role="radiogroup" aria-label={tr('Day')}>
        {[...days, 'none' as const].map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={shown === d}
            className="chip chip--pick"
            onClick={() => setShown(d)}
          >
            {d === 'none' ? tr('No day yet') : tr('Day {0}', d)}
          </button>
        ))}
      </div>
      {shown === 'none' ? (
        <NoDay ctx={ctx} />
      ) : (
        <>
          <Day key={shown} ctx={ctx} day={shown} />
          <Tray ctx={ctx} day={shown} />
        </>
      )}
    </>
  )
}

/** A line on a day outside the place's nights (the last morning) still shows. */
const extraDays = (detail: TripDetail, place: Place) =>
  detail.items
    .filter((i) => i.day_number !== null && onDay(i, place.id, i.day_number))
    .map((i) => i.day_number as number)

function Day({ ctx, day }: { ctx: Ctx; day: number }) {
  const { detail, place, readOnly, onChanged } = ctx
  const [adding, setAdding] = useState<'do' | 'eat' | null>(null)
  const sections = daySections(
    detail,
    place.id,
    day,
    detail.items.filter((i) => onDay(i, place.id, day)),
  )
  const Form = adding === 'do' ? WhatWeDo : WhereWeEat
  return (
    <>
      {sections.length === 0 && <p className="hand form-note">{tr('an empty day, for now')}</p>}
      {sections.map((s) => {
        if (s.kind === 'moment') return <Section key={s.key} ctx={ctx} section={s} />
        // A line with several options is a question of its own ("Saturday dinner"): its options show.
        const asked = s.items.filter((i) => optionCount(detail, i) >= 2)
        const plain = s.items.filter((i) => !asked.includes(i))
        return (
          <Fragment key={s.key}>
            {asked.map((i) => (
              <Asked key={i.id} ctx={ctx} item={i} />
            ))}
            {plain.length > 0 && <Section ctx={ctx} section={{ ...s, items: plain }} />}
          </Fragment>
        )
      })}
      {!readOnly &&
        (adding ? (
          <Form
            detail={detail}
            place={place}
            day={day}
            onAdded={() => {
              setAdding(null)
              onChanged()
            }}
            onCancel={() => setAdding(null)}
          />
        ) : (
          <div className="day-prompts">
            <button
              type="button"
              className="day-prompt"
              onClick={() => setAdding('do')}
              aria-label={tr('What we do on day {0}', day)}
            >
              <i aria-hidden="true">+</i>
              {tr('What we do')}
            </button>
            <button
              type="button"
              className="day-prompt"
              onClick={() => setAdding('eat')}
              aria-label={tr('Where we eat on day {0}', day)}
            >
              <i aria-hidden="true">+</i>
              {tr('Where we eat')}
            </button>
          </div>
        ))}
    </>
  )
}

function Section({ ctx, section }: { ctx: Ctx; section: DaySection }) {
  const [adding, setAdding] = useState(false)
  const moment = section.kind === 'moment' ? section.at.moment : null
  // In the order they were added: picking one doesn't move it under your finger.
  const items =
    section.kind === 'moment'
      ? [...section.at.picked, ...section.at.ideas]
          .filter((i) => i.status !== 'dropped')
          .sort((a, b) => a.position - b.position)
      : section.items
  const one = moment?.kind === 'meal'
  const hint = moment ? (items.length === 0 ? tr('to fill') : one ? tr('pick one') : tr('pick several')) : null
  return (
    <section className="moment" aria-label={section.title}>
      <header className="moment__head">
        <h3 className="moment__name">{section.title}</h3>
        {hint && <small className="moment__hint">{hint}</small>}
      </header>
      <ul className="picks" role={one ? 'radiogroup' : undefined} aria-label={one ? section.title : undefined}>
        {items.map((i) => (
          <Pick key={i.id} ctx={ctx} item={i} one={one} inMoment={Boolean(moment)} />
        ))}
      </ul>
      {moment &&
        !ctx.readOnly &&
        (adding ? (
          <IdeaForm ctx={ctx} moment={moment} onDone={() => setAdding(false)} />
        ) : (
          <button type="button" className="add-row" onClick={() => setAdding(true)}>
            <span className="add-row__plus" aria-hidden="true">
              +
            </span>
            {one ? tr('Add a place') : tr('Add an idea')}
          </button>
        ))}
    </section>
  )
}

/** What it costs: the chosen option, or the only one. Several and none chosen: to decide. */
function priceText(detail: TripDetail, item: Item): string | null {
  const own = detail.options.filter((o) => o.item_id === item.id)
  const option = own.find((o) => o.is_chosen) ?? (own.length === 1 ? own[0] : undefined)
  if (!option) return own.length > 1 ? tr('to decide') : null
  if (isCovered(item, option)) return tr('in the package')
  if (option.amount === null) return null
  return Number(option.amount) === 0
    ? tr('free')
    : formatWhole(Number(option.amount) * Number(option.rate), detail.trip.currency)
}

function Pick({ ctx, item, one, inMoment }: { ctx: Ctx; item: Item; one: boolean; inMoment: boolean }) {
  const { detail, readOnly, decision, onChanged } = ctx
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const picked = item.day_number !== null
  const several = optionCount(detail, item) >= 2
  const chosen = several ? detail.options.find((o) => o.item_id === item.id && o.is_chosen) : undefined
  // "At the hotel", for the line "First dinner": what was chosen is what it's called.
  const { title, decision: asked } = several ? { title: item.name, decision: null } : itemTitle(detail, item)
  const price = priceText(detail, item)

  async function toggle() {
    setError(undefined)
    await run(async () => {
      // Tapping the one that's on takes it off: the meal is to fill again.
      if (inMoment) await pickInMoment(item.id, !picked)
      else await unpickItem(item.id)
      onChanged()
    }, setError)
  }

  return (
    <li className={`pick${picked ? ' pick--on' : ''}`}>
      <div className="pick__line">
        <button
          type="button"
          role={one ? 'radio' : 'checkbox'}
          aria-checked={picked}
          aria-label={tr('Pick {0}', item.name)}
          className="pick__box"
          disabled={readOnly || busy}
          onClick={() => void toggle()}
        >
          <i className={one ? 'pick__mark pick__mark--one' : 'pick__mark'} aria-hidden="true">
            {picked && !one ? '✓' : ''}
          </i>
        </button>
        <button
          type="button"
          className="pick__name"
          aria-expanded={open}
          aria-label={tr('Details of {0}', item.name)}
          onClick={() => setOpen((o) => !o)}
        >
          <span>
            <i className={`cat-dot cat-dot--${item.kind}`} aria-hidden="true" /> {title}
          </span>
          {(chosen || asked || item.note) && (
            <small>{[asked, chosen && tr('with {0}', chosen.name), item.note].filter(Boolean).join(' · ')}</small>
          )}
        </button>
        {price && <span className="pick__price num">{price}</span>}
      </div>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {open && (
        <div className="pick__more">
          <SourceBadge link={item.link} />
          {editing ? (
            <ToTryForm
              detail={detail}
              placeId={item.place_id as string}
              item={item}
              onDone={() => {
                setEditing(false)
                onChanged()
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              {(several || (item.kind === 'activity' && picked)) && decision(item)}
              {!readOnly && (
                <>
                  {picked ? (
                    <Link to={tripBase(detail.trip) + `#place-${item.place_id}`} className="moment__more">
                      {tr('Time, price, booking: on the trip page ›')}
                    </Link>
                  ) : (
                    !several && (
                      <button type="button" className="link-button" onClick={() => setEditing(true)}>
                        {tr('Name, price, note')}
                      </button>
                    )
                  )}
                  <PutOn ctx={ctx} item={item} />
                  <DeleteLine item={item} onDeleted={onChanged} />
                </>
              )}
            </>
          )}
        </div>
      )}
    </li>
  )
}

/** Move it: to a moment or a meal, to a day by itself, or to No day yet. */
function PutOn({ ctx, item, first }: { ctx: Ctx; item: Item; first?: number }) {
  const { detail, place, days, onChanged } = ctx
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const moments = (detail.moments ?? [])
    .filter((m) => m.place_id === place.id && (m.kind !== 'meal' || item.kind === 'restaurant'))
    .sort((a, b) => a.day_number - b.day_number)

  // The day being looked at comes first (the phone's tray).
  const targets = [
    ...moments
      .filter((m) => m.id !== item.moment_id)
      .map((m) => ({ day: m.day_number, value: m.id, label: tr('Day {0} · {1}', m.day_number, momentName(m)) })),
    ...days
      .filter((d) => d !== item.day_number || item.moment_id)
      .map((d) => ({ day: d, value: `day:${d}`, label: tr('Day {0} · by itself', d) })),
  ].sort((a, b) => Number(b.day === first) - Number(a.day === first))

  async function put(to: string) {
    setError(undefined)
    await run(async () => {
      if (to === 'none') await putInMoment(item.id, null)
      else if (to.startsWith('day:')) {
        await putInMoment(item.id, null)
        await setRestaurantDay(item.id, Number(to.slice(4)))
      } else await putInMoment(item.id, to)
      onChanged()
    }, setError)
  }

  return (
    <div className="pick__put">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <select
        className="field__input"
        aria-label={tr('Put {0} on', item.name)}
        value=""
        disabled={busy}
        onChange={(e) => e.target.value && void put(e.target.value)}
      >
        <option value="">{tr('Put on…')}</option>
        {targets.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
        {(item.day_number !== null || item.moment_id) && <option value="none">{tr('No day yet')}</option>}
      </select>
    </div>
  )
}

function IdeaForm({ ctx, moment, onDone }: { ctx: Ctx; moment: Moment; onDone: () => void }) {
  const { detail, place, onChanged } = ctx
  const [at, setAt] = useState<CityValue>(emptyCity)
  const [price, setPrice] = useState('')
  const [errors, setErrors] = useState<{ name?: string; price?: string; form?: string }>({})
  const { busy, run } = useSaving()
  const near = nearOf(place)
  const id = `idea-${moment.id}`

  async function submit(e: FormEvent) {
    e.preventDefault()
    const amount = price.trim() ? parseAmount(price) : null
    const found = {
      ...(at.name.trim() ? {} : { name: tr('Give it a name.') }),
      ...(price.trim() && amount === null ? { price: tr('Enter an amount, like 30.') } : {}),
    }
    setErrors(found)
    if (Object.keys(found).length) return
    await run(
      async () => {
        const name = at.name.trim()
        const item = await addToMoment({
          momentId: moment.id,
          kind: moment.kind === 'meal' ? 'restaurant' : 'activity',
          name,
          amount,
          pick: false,
        })
        if (at.latitude !== null || at.googleId) await setItemPlace(item, { ...at, name })
        onDone()
        onChanged()
      },
      (form) => setErrors({ form }),
    )
  }

  return (
    <form className="add-item" noValidate onSubmit={(e) => void submit(e)}>
      {errors.form && <FormMessage tone="error">{errors.form}</FormMessage>}
      <CityField
        id={id}
        label={tr('Name')}
        value={at}
        onChange={setAt}
        placeholder={moment.kind === 'meal' ? tr('La Cevichería') : tr('Castillo San Felipe')}
        error={errors.name}
        autoFocus
        naming
        search={(q, signal) => searchSpots(q, near, signal)}
        known={(q) => rememberedSpots(q, near)}
        google={{ near }}
        readLinks
        looking={tr('looking for it nearby…')}
      />
      <div className={`field${errors.price ? ' field--error' : ''}`}>
        <label htmlFor={`${id}-price`} className="field__label">
          {tr('Price for everyone')} <span className="field__optional">{tr('(optional)')}</span>
        </label>
        <div className="field__box">
          <input
            id={`${id}-price`}
            className="field__input num"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          <span className="field__unit">{detail.trip.currency}</span>
        </div>
        {errors.price && <p className="field__error">{errors.price}</p>}
      </div>
      <FormActions busy={busy} submitLabel={tr('Add')} onCancel={onDone} />
    </form>
  )
}

/** A line that is a question ("Saturday dinner"): its options, pick one. */
function Asked({ ctx, item }: { ctx: Ctx; item: Item }) {
  return (
    <div className="moment">
      <header className="moment__head">
        <h3 className="moment__name">{item.name}</h3>
        <small className="moment__hint">{tr('pick one')}</small>
      </header>
      {ctx.decision(item)}
      {!ctx.readOnly && <PutOn ctx={ctx} item={item} />}
    </div>
  )
}

/** What waits with no day in a place: nothing on a day, in a moment, or dropped. */
const waitingIn = (detail: TripDetail, place: Place) =>
  detail.items.filter(
    (i) =>
      i.place_id === place.id &&
      (i.kind === 'activity' || i.kind === 'restaurant') &&
      i.day_number === null &&
      !i.moment_id &&
      i.status !== 'dropped',
  )

/** The phone's No day yet (28 Nov): always at the bottom while a day scrolls, ready to put on it. */
function Tray({ ctx, day }: { ctx: Ctx; day: number }) {
  const [open, setOpen] = useState(false)
  const items = waitingIn(ctx.detail, ctx.place)
  if (ctx.readOnly || items.length === 0) return null
  return (
    <div className="days-tray">
      <button type="button" className="days-tray__head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {tr('No day yet ·')} {items.length}
        <span aria-hidden="true">{open ? '▾' : '▴'}</span>
      </button>
      {open && (
        <ul className="picks days-tray__list" aria-label={tr('No day yet')}>
          {items.map((i) => (
            <li key={i.id} className="pick days-tray__item">
              <span>
                <i className={`cat-dot cat-dot--${i.kind}`} aria-hidden="true" /> {i.name}
              </span>
              <PutOn ctx={ctx} item={i} first={day} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Ideas with no day (To try), and decisions not on a day yet. */
function NoDay({ ctx }: { ctx: Ctx }) {
  const { detail, place, readOnly, onChanged } = ctx
  const [adding, setAdding] = useState(false)
  const none = waitingIn(detail, place)
  const ideas = none.filter((i) => isToTry(i, detail.options))
  const others = none.filter((i) => !ideas.includes(i))
  return (
    <>
      {none.length === 0 && <p className="hand form-note">{tr('no idea waiting')}</p>}
      <ul className="picks">
        {ideas.map((i) => (
          <Waiting key={i.id} ctx={ctx} item={i} />
        ))}
      </ul>
      {others.map((i) => (
        <Asked key={i.id} ctx={ctx} item={i} />
      ))}
      {!readOnly &&
        (adding ? (
          <ToTryForm
            detail={detail}
            placeId={place.id}
            onDone={() => {
              setAdding(false)
              onChanged()
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button type="button" className="add-row" onClick={() => setAdding(true)}>
            <span className="add-row__plus" aria-hidden="true">
              +
            </span>
            {tr('Add an idea')}
          </button>
        ))}
    </>
  )
}

function Waiting({ ctx, item }: { ctx: Ctx; item: Item }) {
  const { detail, readOnly, onChanged } = ctx
  const [open, setOpen] = useState(false)
  const price = priceText(detail, item)
  return (
    <li className="pick">
      <div className="pick__line pick__line--waiting">
        <button
          type="button"
          className="pick__name"
          aria-expanded={open}
          aria-label={tr('Details of {0}', item.name)}
          onClick={() => setOpen((o) => !o)}
        >
          <span>
            <i className={`cat-dot cat-dot--${item.kind}`} aria-hidden="true" /> {item.name}
          </span>
          {item.note && <small>{item.note}</small>}
        </button>
        {price && <span className="pick__price num">{price}</span>}
      </div>
      {!readOnly && <PutOn ctx={ctx} item={item} />}
      {open && (
        <div className="pick__more">
          <SourceBadge link={item.link} />
          {!readOnly && (
            <>
              <ToTryForm
                detail={detail}
                placeId={item.place_id as string}
                item={item}
                onDone={() => {
                  setOpen(false)
                  onChanged()
                }}
                onCancel={() => setOpen(false)}
              />
            </>
          )}
        </div>
      )}
    </li>
  )
}
