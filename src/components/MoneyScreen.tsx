import { TripFeedback } from './trip/TripFeedback'
import { tr } from '../lib/i18n'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { loadTrip, useDemo, useTripId, useViewer } from '../lib/demo'
import { DemoStrip, YourTurn, demoShare } from './DemoParts'
import { useAuth } from '../lib/authContext'
import { explainAuthError } from '../lib/authForm'
import { Loading } from '../lib/auth'
import { getMoney, type TripDetail, type TripMoney } from '../lib/trips'
import { tripSubtitle } from '../lib/tripText'
import { budgetView, isSolo, type Mode } from '../lib/tripView'
import { readFresh, readOnce, recall, tripKey } from '../lib/tripCache'
import { FormMessage } from './AuthForm'
import { Columns } from './Columns'
import { SketchBox } from './Sketch'
import { TripTopBar } from './trip/TripTopBar'
import { TripBudget } from './TripBudget'
import { TripNav } from './TripNav'
import { TripWideFrame } from './trip/TripWideFrame'
import { useWide } from '../lib/useWide'

/** money: undefined while it's still being read (the notebook itself is already open). */
type Data = { detail: TripDetail | null; money: TripMoney | null | undefined }

export type MoneyPage = {
  detail: TripDetail
  money: TripMoney
  viewer: string | null
  mode: Mode
  solo: boolean
  reload: () => void
}

/**
 * Budget and Who paid (build 4): the trip's cover on top, the bottom bar, and in between the
 * page's cards. Loads the trip and its money side together.
 */
export function MoneyScreen({ children }: { children: (page: MoneyPage) => ReactNode }) {
  const wide = useWide()
  const tripId = useTripId()
  const demo = useDemo()
  const { session } = useAuth()
  const key = `money:${demo?.base ?? ''}:${tripId}`
  const [data, setData] = useState<Data | undefined>(() => {
    const last = recall<Data>(key)
    // Deleted or not shared any more: never kept on screen.
    const before = last?.detail ? last : undefined
    // Coming from Trip or Compare: the notebook is open already, only the amounts are missing.
    const detail = recall<TripDetail>(tripKey(demo?.base, tripId))
    return before ?? (detail && { detail, money: undefined })
  })
  const [error, setError] = useState<string>()
  const [mode, setMode] = useState<Mode>('mine')
  const viewer = useViewer(data?.detail, session?.user.id)

  const fetchAll = useCallback(
    (read: typeof readOnce): Promise<Data> =>
      read(key, async () => {
        // Read at the same time, not one after the other. A share link never shows who paid what: no money side.
        const [detail, money] = await Promise.all([
          read(tripKey(demo?.base, tripId), () => loadTrip(demo, tripId)),
          demo?.share ? null : getMoney(tripId),
        ])
        if (!detail) return { detail, money: null }
        return { detail, money: demo?.share ? (detail.shared?.money ?? null) : money }
      }),
    [demo, tripId, key],
  )

  useEffect(() => {
    let active = true
    fetchAll(readOnce)
      .then((d) => {
        if (active) setData(d)
      })
      .catch((e) => active && !recall(key) && setError(explainAuthError(e).message))
    return () => {
      active = false
    }
  }, [fetchAll, key])

  const reload = () =>
    void fetchAll(readFresh)
      .then(setData)
      .catch((e) => setError(explainAuthError(e).message))

  if (error) {
    return (
      <div className="screen">
        <TripTopBar title={tr('Voyage Fare')} />
        <div className="screen__body">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      </div>
    )
  }
  if (data === undefined) return <Loading what="notebook" />
  const { detail, money } = data
  if (!detail || money === null) {
    return (
      <div className="screen">
        <TripTopBar title={tr('Voyage Fare')} />
        <div className="screen__body">
          <p className="screen__intro">
            {tr('This trip isn’t here.')} <Link to="/trips">{tr('Back to your trips')}</Link>
          </p>
        </div>
      </div>
    )
  }

  const solo = isSolo(detail)
  const shownMode: Mode = solo ? 'total' : mode
  if (wide)
    return (
      <TripWideFrame detail={detail} userId={session?.user.id} solo={solo}>
        <DemoStrip detail={detail} />
        <TripBudget
          view={budgetView(detail, viewer, shownMode)}
          currency={detail.trip.currency}
          mode={shownMode}
          onMode={setMode}
          mineLabel={detail.trip.is_demo ? demoShare(detail, viewer) : undefined}
          solo={solo}
        />
        <Columns className="cards cards--wide">
          {money ? children({ detail, money, viewer, mode: shownMode, solo, reload }) : <Loading />}
          <YourTurn detail={detail} />
        </Columns>
        <TripFeedback tripName={detail.trip.name} />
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
      <DemoStrip detail={detail} />
      <TripBudget
        view={budgetView(detail, viewer, shownMode)}
        currency={detail.trip.currency}
        mode={shownMode}
        onMode={setMode}
        mineLabel={detail.trip.is_demo ? demoShare(detail, viewer) : undefined}
        solo={solo}
      />
      <div className="cards">
        {money ? children({ detail, money, viewer, mode: shownMode, solo, reload }) : <Loading />}
        <YourTurn detail={detail} />
        <TripFeedback tripName={detail.trip.name} />
      </div>
      <TripNav tripId={detail.trip.id} solo={solo} />
    </div>
  )
}

/** One section of Budget or Who paid: a sheet like a place, its title and total in the head (13 Nov). */
export function Card({
  title,
  small,
  total,
  dashed = false,
  seed,
  children,
}: {
  title: string
  small?: string
  total?: string
  dashed?: boolean
  seed: number
  children: ReactNode
}) {
  return (
    <SketchBox weight="light" dashed={dashed} className={`card${dashed ? ' card--plain' : ''}`} seed={seed}>
      <section aria-label={title}>
        <header className="card__head">
          <h2>
            {title}
            {small && <small>{small}</small>}
          </h2>
          {total && <b className="num">{total}</b>}
        </header>
        {children}
      </section>
    </SketchBox>
  )
}
