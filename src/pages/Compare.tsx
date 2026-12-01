import { TripFeedback } from '../components/trip/TripFeedback'
import { tr } from '../lib/i18n'
import { tripBase, useTripId, useViewer, useDemo } from '../lib/demo'
import { DemoStrip, YourTurn, demoShare } from '../components/DemoParts'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { FormMessage } from '../components/AuthForm'
import { DaysPage } from '../components/compare/DaysPage'
import { FolderTabs } from '../components/compare/FolderTabs'
import { OptionCard } from '../components/compare/OptionCard'
import { OptionForm } from '../components/compare/OptionForm'
import { StaysMap, type PricePin } from '../components/compare/StaysMap'
import { nearOf } from '../lib/itemDetails'
import { DeleteLine } from '../components/trip/DeleteLine'
import { Sketch, SketchBox } from '../components/Sketch'
import { TripTopBar } from '../components/trip/TripTopBar'
import { TripWideFrame } from '../components/trip/TripWideFrame'
import { useAirports } from '../lib/airports'
import { useWide } from '../lib/useWide'
import { OptionColumns } from '../components/compare/OptionColumns'
import { TripBudget } from '../components/TripBudget'
import { TripNav } from '../components/TripNav'
import { Loading } from '../lib/auth'
import { useTrip } from '../lib/useTrip'
import { formatMoney, formatWhole } from '../lib/money'
import { useAuth } from '../lib/authContext'
import {
  optionLines,
  roomsOf,
  subjectsFor,
  tabOr,
  tabsFor,
  stayToChoose,
  tabToDecide,
  type Sort,
  type Subject,
  type Tab,
  isCovered,
} from '../lib/options'
import { tripSubtitle } from '../lib/tripText'
import {
  addItemWithOption,
  addOption,
  chooseOption,
  deleteItem,
  deleteOption,
  setFavourite,
  updateOption,
  type Item,
  type ItemKind,
  type TicketMode,
  type TripDetail,
} from '../lib/trips'
import { budgetView, daysText, isSolo, type Mode } from '../lib/tripView'
import { useSaving } from '../lib/useSaving'

const EMPTY: Record<Tab, { kind: ItemKind; add: string; none: (where: string) => string }> = {
  travel: { kind: 'transport', add: '', none: () => '' },
  stay: { kind: 'housing', add: tr('Add a place to stay'), none: (w) => tr('No place to stay yet in {0}', w) },
  around: {
    kind: 'car_rental',
    add: tr('Add a way to get around'),
    none: (w) => tr('Nothing to get around {0} yet', w),
  },
  days: { kind: 'activity', add: tr('Add an activity'), none: (w) => tr('Nothing to do yet in {0}', w) },
  activities: { kind: 'activity', add: tr('Add an activity'), none: (w) => tr('No activities yet in {0}', w) },
  food: { kind: 'restaurant', add: tr('Add a place to eat'), none: (w) => tr('No places to eat yet in {0}', w) },
}

/**
 * Compare (mockups 2 and 10): the notebook's pages, one per category. Folder tabs for the
 * categories, "turn the page" between journeys or places, the options side by side.
 */
export function Compare() {
  const wide = useWide()
  const tripId = useTripId()
  const { session } = useAuth()
  const [params, setParams] = useSearchParams()
  const { detail, loadError, load } = useTrip(tripId)
  const viewer = useViewer(detail, session?.user.id)
  const [mode, setMode] = useState<Mode>('mine')
  const demo = useDemo()

  if (loadError) {
    return (
      <div className="screen">
        <TripTopBar title={tr('Compare')} />
        <div className="screen__body">
          <FormMessage tone="error">{loadError}</FormMessage>
        </div>
      </div>
    )
  }
  if (detail === undefined) return <Loading what="notebook" />
  if (detail === null) {
    return (
      <div className="screen">
        <TripTopBar title={tr('Compare')} />
        <div className="screen__body">
          <p className="screen__intro">
            {tr('This trip isn’t here.')} <Link to="/trips">{tr('Back to your trips')}</Link>
          </p>
        </div>
      </div>
    )
  }

  // The demo opens on a stay still to choose, the best of Compare at once.
  const first = detail.trip.is_demo && !demo?.share && !params.has('tab') ? stayToChoose(detail) : undefined
  const tab = first ? 'stay' : tabOr(detail, params.get('tab'))
  const subjects = subjectsFor(detail, tab)
  const index = Math.max(
    0,
    subjects.findIndex((s) => s.key === (first ?? params.get('page'))),
  )
  const subject = subjects[index]
  const solo = isSolo(detail)
  const shownMode: Mode = solo ? 'total' : mode
  const go = (next: { tab?: Tab; page?: string }) => {
    const p = new URLSearchParams()
    p.set('tab', next.tab ?? tab)
    if (next.page) p.set('page', next.page)
    setParams(p, { replace: true })
  }

  const inner = (
    <>
      <DemoStrip detail={detail} />
      <TripBudget
        view={budgetView(detail, viewer, shownMode)}
        currency={detail.trip.currency}
        mode={shownMode}
        onMode={setMode}
        mineLabel={detail.trip.is_demo ? demoShare(detail, viewer) : undefined}
        solo={solo}
      />

      <FolderTabs tabs={tabsFor(detail)} tab={tab} todo={(t) => tabToDecide(detail, t)} onTab={(t) => go({ tab: t })} />

      {subject ? (
        <div className="compare-page">
          <SketchBox weight="light" className="compare-sheet" seed={41 + index}>
            {/* The page head (Compare v4): the place and its dates by hand; the neighbours turn the page. */}
            <header className="page-head">
              {index > 0 ? (
                <button
                  type="button"
                  className="page-head__turn"
                  onClick={() => go({ page: subjects[index - 1].key })}
                  aria-label={tr('Previous page')}
                >
                  ‹ {subjects[index - 1].title}
                </button>
              ) : (
                <span />
              )}
              <div className="page-head__mid">
                <h2>{subject.title}</h2>
                <p>{subject.note}</p>
              </div>
              {index < subjects.length - 1 ? (
                <button
                  type="button"
                  className="page-head__turn page-head__turn--next"
                  onClick={() => go({ page: subjects[index + 1].key })}
                  aria-label={tr('Next page')}
                >
                  {subjects[index + 1].title} ›
                </button>
              ) : (
                <span />
              )}
            </header>
            {tab === 'days' && subject.place ? (
              <DaysPage
                key={subject.place.id}
                detail={detail}
                place={subject.place}
                startDay={Number(params.get('day')) || null}
                wide={wide}
                decision={(item) => (
                  <ItemOptions
                    key={item.id}
                    detail={detail}
                    item={item}
                    subject={subject}
                    showName={false}
                    cards
                    viewer={viewer}
                    mode={shownMode}
                    onChanged={() => void load()}
                  />
                )}
                onChanged={() => void load()}
              />
            ) : subject.items.length === 0 ? (
              <EmptyPage detail={detail} tab={tab} subject={subject} onChanged={() => void load()} />
            ) : (
              subject.items.map((item) => (
                <ItemOptions
                  key={item.id}
                  detail={detail}
                  item={item}
                  subject={subject}
                  showName={tab !== 'travel'}
                  viewer={viewer}
                  mode={shownMode}
                  onChanged={() => void load()}
                />
              ))
            )}
          </SketchBox>
        </div>
      ) : (
        <div className="screen__body">
          <SketchBox tape="mustard" className="empty" seed={81}>
            <Sketch name="compare-empty" width={230} />
            <h2 className="empty__title">{tab === 'travel' ? tr('No journeys yet') : tr('Add a place first')}</h2>
            <p className="hand empty__note">
              {tab === 'travel' ? tr('where are you flying?') : tr('then compare what’s there')}
            </p>
            <p className="field__hint">
              {tab === 'travel'
                ? tr(
                    'Add a ticket from the trip page (Whole trip → Transport): it becomes a journey here, with its options.',
                  )
                : tr('Places are added on the trip page.')}
            </p>
            <Link to={tripBase(detail.trip)} className="button button--quiet">
              {tr('Go to the trip')}
            </Link>
          </SketchBox>
        </div>
      )}

      <div className="screen__body">
        <YourTurn detail={detail} />
        <TripFeedback tripName={detail.trip.name} />
      </div>
    </>
  )
  if (wide)
    return (
      <TripWideFrame detail={detail} userId={session?.user.id} solo={solo}>
        {inner}
      </TripWideFrame>
    )
  return (
    <div className="screen screen--trip">
      <TripTopBar
        title={detail.trip.name}
        subtitle={tripSubtitle(detail.trip, detail.travellers.length)}
        tripId={detail.trip.id}
        travellers={detail.travellers}
        userId={session?.user.id}
        detail={detail}
      />
      {inner}
      <TripNav tripId={detail.trip.id} solo={solo} />
    </div>
  )
}

/** One item's options, side by side, with Choose, ♥ and "+ Add an option". */
function ItemOptions({
  detail,
  item,
  subject,
  showName,
  viewer,
  mode,
  cards = false,
  onChanged,
}: {
  detail: TripDetail
  item: Item
  subject: Subject
  showName: boolean
  /** Inside a day's column: always the cards, there's no room for the table. */
  cards?: boolean
  viewer: string | null
  mode: Mode
  onChanged: () => void
}) {
  const wide = useWide() && !cards
  const [sort, setSort] = useState<Sort>('cheapest')
  // The demo: look at the options and which one is circled, but no circling another (build 7).
  const readOnly = detail.trip.is_demo
  const [editing, setEditing] = useState<string | null>(null) // an option id, 'new', or nothing
  const { busy, run } = useSaving()
  const [error, setError] = useState<string>()
  const roundTrip = detail.legs.some((l) => l.item_id === item.id && l.leg_number === 2)
  const airports = useAirports(item.kind === 'transport')
  const lines = optionLines(detail, item, viewer, mode, sort, airports)
  const defaultMode = (detail.legs.find((l) => l.item_id === item.id)?.mode ?? 'plane') as TicketMode
  const timed = lines.filter((l) => l.minutes !== null).length > 1
  // Stays on a map (maps-v6): each option's price where it is; a tap brings its card up.
  const [focused, setFocused] = useState<string | null>(null)
  const pins: PricePin[] =
    item.kind === 'housing'
      ? lines
          .filter((l) => l.option.latitude != null && l.option.longitude != null)
          .map((l) => ({
            id: l.option.id,
            latitude: l.option.latitude as number,
            longitude: l.option.longitude as number,
            text:
              l.option.amount === null
                ? l.option.name.slice(0, 14)
                : isCovered(item, l.option)
                  ? tr('in the package')
                  : formatWhole(Number(l.option.amount) * Number(l.option.rate), detail.trip.currency),
            chosen: l.option.is_chosen,
          }))
      : []
  // The group's label, like the trip page's "DAY 1": its day, the decision, who it's for, what's left.
  const sharedBy = detail.shares.filter((x) => x.item_id === item.id).length
  const label: { text: string; tone?: 'what' | 'todo' | 'dropped' }[] = [
    !cards && daysText(item, detail.trip.start_date)
      ? { text: daysText(item, detail.trip.start_date) as string }
      : null,
    showName ? { text: item.name, tone: 'what' as const } : null,
    sharedBy > 0 && sharedBy < detail.travellers.length ? { text: tr('for {0}', sharedBy) } : null,
    item.status === 'dropped'
      ? { text: 'dropped', tone: 'dropped' as const }
      : !detail.options.some((o) => o.item_id === item.id && o.is_chosen)
        ? { text: tr('to decide'), tone: 'todo' as const }
        : null,
  ].filter((p): p is { text: string; tone?: 'what' | 'todo' | 'dropped' } => p !== null)

  async function act(action: () => Promise<void>) {
    setError(undefined)
    await run(async () => {
      await action()
      onChanged()
    }, setError)
  }

  const form = (option?: (typeof lines)[number]['option']) => (
    <SketchBox weight="light" className="form__sheet panel-form" seed={91}>
      <h3 className="sheet-title">{option ? tr('Change {0}', option.name) : tr('Add an option')}</h3>
      <OptionForm
        kind={item.kind as ItemKind}
        roundTrip={roundTrip}
        defaultMode={defaultMode}
        currency={detail.trip.currency}
        initial={option}
        travellers={detail.travellers}
        initialRooms={option ? roomsOf(detail, option.id) : []}
        near={nearOf(subject.place)}
        tripId={detail.trip.id}
        submitLabel={option ? tr('Save') : tr('Add the option')}
        onSubmit={async (input) => {
          if (option) await updateOption(option.id, input)
          else await addOption(detail, item.id, input)
          setEditing(null)
          onChanged()
        }}
        onDelete={
          option
            ? async () => {
                await deleteOption(option.id)
                setEditing(null)
                onChanged()
              }
            : undefined
        }
        onDeleteLine={
          option && lines.length === 1
            ? async () => {
                await deleteItem(item.id)
                setEditing(null)
                onChanged()
              }
            : undefined
        }
        onCancel={() => setEditing(null)}
      />
    </SketchBox>
  )

  return (
    <section className="compare-item" aria-label={item.name}>
      {(label.length > 0 || timed) && (
        <div className="compare-item__head">
          <p className="item-group__label">
            {label.map((part, i) => (
              <span key={part.text} className={part.tone ? `compare-item__${part.tone}` : undefined}>
                {i > 0 && ' · '}
                {part.text}
              </span>
            ))}
          </p>
          {timed && (
            <div className="switch" role="radiogroup" aria-label={tr('Sort')}>
              <button type="button" role="radio" aria-checked={sort === 'cheapest'} onClick={() => setSort('cheapest')}>
                {tr('Cheapest')}
              </button>
              <button type="button" role="radio" aria-checked={sort === 'fastest'} onClick={() => setSort('fastest')}>
                {tr('Fastest')}
              </button>
            </div>
          )}
        </div>
      )}
      {item.status === 'dropped' && (
        <p className="field__hint compare-item__note">{tr('Kept for the record. Choose one to bring it back.')}</p>
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {wide ? (
        <div className={pins.length > 0 ? 'compare-wide compare-wide--map' : 'compare-wide'}>
          <OptionColumns
            lines={lines}
            item={item}
            place={subject.place}
            currency={detail.trip.currency}
            roundTrip={roundTrip}
            focused={focused}
            readOnly={readOnly}
            busy={busy}
            onChoose={(id) => void act(() => chooseOption(id))}
            onFavourite={(id, on) => void act(() => setFavourite(id, on))}
            onEdit={(id) => setEditing(id)}
            onFocus={setFocused}
          />
          {pins.length > 0 && (
            <div className="compare-wide__map">
              <StaysMap
                pins={pins}
                focused={focused}
                label={tr('Map of the places to stay') + (subject.place ? tr(' in {0}', subject.place.name) : '')}
                onPick={setFocused}
              />
              <p className="hand stays-map__note">{tr('hover a column: its price lights up')}</p>
            </div>
          )}
        </div>
      ) : (
        <>
          {pins.length > 0 && (
            <>
              <StaysMap
                pins={pins}
                focused={focused}
                label={tr('Map of the places to stay') + (subject.place ? tr(' in {0}', subject.place.name) : '')}
                onPick={(optionId) => {
                  setFocused(optionId)
                  document.getElementById(`opt-${optionId}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
                }}
              />
              <p className="hand stays-map__note">{tr('tap a price: its card comes up')}</p>
            </>
          )}
          <ul className="opts">
            {lines.map((line) =>
              editing === line.option.id ? (
                <li key={line.option.id}>{form(line.option)}</li>
              ) : (
                <OptionCard
                  key={line.option.id}
                  line={line}
                  item={item}
                  place={subject.place}
                  currency={detail.trip.currency}
                  travellers={detail.shares.filter((s) => s.item_id === item.id).length || detail.travellers.length}
                  roundTrip={roundTrip}
                  busy={busy}
                  readOnly={readOnly}
                  focused={focused === line.option.id}
                  onEdit={() => !readOnly && setEditing(line.option.id)}
                  rooms={roomsOf(detail, line.option.id).map(
                    (r) =>
                      `${r.name} ${formatMoney(r.amount, line.option.currency)}${r.occupants.length ? ` · ${r.occupants.map((t) => detail.travellers.find((x) => x.id === t)?.name).join(', ')}` : ''}`,
                  )}
                  onChoose={() => void act(() => chooseOption(line.option.id))}
                  onFavourite={() => void act(() => setFavourite(line.option.id, !line.option.is_favourite))}
                />
              ),
            )}
          </ul>
        </>
      )}
      {wide && editing && editing !== 'new' && form(lines.find((l) => l.option.id === editing)?.option)}
      {editing === 'new' ? (
        form()
      ) : readOnly ? null : (
        <button type="button" className="add-row" onClick={() => setEditing('new')}>
          <span className="add-row__plus" aria-hidden="true">
            +
          </span>
          {item.kind === 'transport' ? tr('Add a travel option') : tr('Add an option')}
        </button>
      )}
      {lines.length === 0 && !readOnly && editing === null && <DeleteLine item={item} onDeleted={onChanged} />}
    </section>
  )
}

/** A place with nothing yet in this category: the first option creates the item too. */
function EmptyPage({
  detail,
  tab,
  subject,
  onChanged,
}: {
  detail: TripDetail
  tab: Tab
  subject: Subject
  onChanged: () => void
}) {
  const [adding, setAdding] = useState(false)
  const empty = EMPTY[tab]
  const where = subject.place?.name ?? tr('the trip')
  return (
    <div className="empty compare-empty">
      {!adding && <Sketch name="compare-empty" width={200} />}
      <h2 className="empty__title">{empty.none(where)}</h2>
      {adding ? (
        <OptionForm
          kind={empty.kind}
          roundTrip={false}
          defaultMode="plane"
          currency={detail.trip.currency}
          travellers={detail.travellers}
          near={nearOf(subject.place)}
          tripId={detail.trip.id}
          submitLabel={tr('Add the option')}
          onSubmit={async (input) => {
            await addItemWithOption(
              detail,
              { placeId: subject.place?.id ?? null, kind: empty.kind, name: input.name },
              input,
            )
            setAdding(false)
            onChanged()
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <>
          <p className="hand empty__note">{tr('add a few, keep your coup de cœur')}</p>
          <button type="button" className="button button--primary button--wide" onClick={() => setAdding(true)}>
            + {empty.add}
          </button>
        </>
      )}
    </div>
  )
}
