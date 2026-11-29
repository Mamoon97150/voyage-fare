import { tr } from '../../lib/i18n'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { tripBase } from '../../lib/demo'
import { momentName, type DaySection } from '../../lib/moments'
import { dayLabel } from '../../lib/tripView'
import { plural } from '../../lib/tripText'
import { deleteMoment, updateMoment, type Item, type Moment, type TripDetail } from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'
import { FormMessage } from '../AuthForm'
import { FormActions } from '../FormActions'
import { useOnePanel } from '../../lib/useOnePanel'

/*
 * A day's moments on the trip page (mockup days-v7, 28 Nov): only what's picked, under its moment.
 * Nothing picked yet, or more ideas: a link to the same moment on Compare.
 */
export function DayMoments({
  detail,
  sections,
  days,
  readOnly,
  row,
  onChanged,
}: {
  detail: TripDetail
  sections: DaySection[]
  /** The place's own days, to move a moment. */
  days: number[]
  readOnly: boolean
  row: (item: Item) => ReactNode
  onChanged: () => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  useOnePanel(editing, () => setEditing(null))
  return (
    <>
      {sections.map((section) => {
        if (section.kind === 'lines')
          return (
            <section key={section.key} className="moment" aria-label={section.title}>
              <header className="moment__head">
                <h3 className="moment__name">{section.title}</h3>
              </header>
              <ul className="item-list">{section.items.map(row)}</ul>
            </section>
          )
        const { moment, picked, ideas } = section.at
        const to = `${tripBase(detail.trip)}/compare?tab=days&page=${moment.place_id}&day=${moment.day_number}`
        return (
          <section key={moment.id} className="moment" aria-label={momentName(moment)}>
            <header className="moment__head">
              <h3 className="moment__name">{momentName(moment)}</h3>
              {!readOnly && editing !== moment.id && (
                <button
                  type="button"
                  className="place__edit"
                  aria-label={tr('Change {0}', momentName(moment))}
                  onClick={() => setEditing(moment.id)}
                >
                  {tr('Edit')}
                </button>
              )}
            </header>
            {editing === moment.id && (
              <MomentForm
                detail={detail}
                moment={moment}
                days={days}
                onDone={() => {
                  setEditing(null)
                  onChanged()
                }}
                onCancel={() => setEditing(null)}
              />
            )}
            {picked.length > 0 && <ul className="item-list">{picked.map(row)}</ul>}
            {picked.length === 0 ? (
              <Link to={to} className="ghost-line moment__empty">
                <span className="dot dot--none" aria-hidden="true" />
                <span>{tr('nothing picked yet')}</span>
                <span className="ghost-line__go">
                  {ideas.length ? tr('see {0}', plural(ideas.length, 'idea')) : tr('add ideas')} ›
                </span>
              </Link>
            ) : (
              ideas.length > 0 && (
                <Link to={to} className="moment__more">
                  {plural(ideas.length, 'more idea')} {tr('in Compare ›')}
                </Link>
              )
            )}
          </section>
        )
      })}
    </>
  )
}

function MomentForm({
  detail,
  moment,
  days,
  onDone,
  onCancel,
}: {
  detail: TripDetail
  moment: Moment
  days: number[]
  onDone: () => void
  onCancel: () => void
}) {
  const [name, setName] = useState(moment.name)
  const [day, setDay] = useState(String(moment.day_number))
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const choices = [...new Set([...days, moment.day_number])].sort((a, b) => a - b)
  // Another lunch that day already: they can't both be it.
  const taken = (d: number) =>
    moment.meal !== null &&
    (detail.moments ?? []).some(
      (m) => m.id !== moment.id && m.place_id === moment.place_id && m.day_number === d && m.meal === moment.meal,
    )

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError(tr('Give it a name.'))
    if (taken(Number(day))) return setError(tr('There’s already a {0} that day.', tr(moment.meal as string)))
    await run(async () => {
      await updateMoment(moment.id, { name: name.trim(), day_number: Number(day) })
      onDone()
    }, setError)
  }

  return (
    <form className="add-item" noValidate onSubmit={(e) => void submit(e)}>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="field">
        <label htmlFor={`moment-${moment.id}`} className="field__label">
          {tr('Name')}
        </label>
        <input
          id={`moment-${moment.id}`}
          className="field__input"
          value={name}
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`moment-day-${moment.id}`} className="field__label">
          {tr('Day')}
        </label>
        <select
          id={`moment-day-${moment.id}`}
          className="field__input"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        >
          {choices.map((d) => (
            <option key={d} value={d}>
              {dayLabel(d, detail.trip.start_date)}
            </option>
          ))}
        </select>
        <p className="field__hint">{tr('What’s in it follows.')}</p>
      </div>
      <FormActions
        busy={busy}
        submitLabel={tr('Save')}
        onCancel={onCancel}
        deleteName={momentName(moment)}
        deleteNote={tr('What’s picked stays on its day, the ideas go to To try.')}
        onDelete={async () => {
          await deleteMoment(moment.id)
          onDone()
        }}
      />
    </form>
  )
}
