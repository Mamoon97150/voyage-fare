import { TripFeedback } from '../components/trip/TripFeedback'
import { tr } from '../lib/i18n'
import { Fragment, useMemo } from 'react'
import { Link } from 'react-router'
import { useDemo, useTripId, useViewer } from '../lib/demo'
import { FormMessage } from '../components/AuthForm'
import { RouteMap } from '../components/RouteMap'
import { MissingNote } from '../components/trip/RouteCard'
import { Loading } from '../lib/auth'
import { useTrip } from '../lib/useTrip'
import { useAuth } from '../lib/authContext'
import { formatWhole } from '../lib/money'
import { onlyPackage } from '../lib/moneyPages'
import { routeOf } from '../lib/route'
import { plural, shortDay } from '../lib/tripText'
import { legsAfter, MODES, placeTotal } from '../lib/tripView'
import type { TicketMode } from '../lib/trips'
import { Icon } from '../components/Icon'

const day = (iso: string | null) => (iso ? shortDay(iso) : null)

/**
 * The big route map (mockup route-map-v4, step 2): zoom and drag, and under it the stops in order,
 * with their nights and your share there. A stop opens its sheet on the trip page.
 */
export function RoutePage() {
  const tripId = useTripId()
  const { session } = useAuth()
  const { detail, loadError: error } = useTrip(tripId)
  const viewer = useViewer(detail, session?.user.id)
  const demo = useDemo()
  const base = demo ? demo.base : `/trips/${tripId}`

  const route = useMemo(() => (detail ? routeOf(detail) : null), [detail])

  if (error)
    return (
      <Shell tripId={tripId}>
        <FormMessage tone="error">{error}</FormMessage>
      </Shell>
    )
  if (detail === null) {
    return (
      <Shell tripId={tripId}>
        <p className="screen__intro">
          {tr('This trip isn’t here.')} <Link to="/trips">{tr('Back to your trips')}</Link>
        </p>
      </Shell>
    )
  }
  if (detail === undefined || !route) return <Loading what="notebook" />

  const currency = detail.trip.currency
  const via = (afterPlaceId: string | null) =>
    legsAfter(detail, afterPlaceId)
      .filter((l) => l.leg.via)
      .map((l) => ({
        icon: MODES[l.leg.mode as TicketMode]?.icon ?? ('other' as const),
        text: tr('via {0}', l.leg.via),
      }))

  return (
    <Shell tripId={tripId}>
      {route.pinned.length > 0 ? (
        <RouteMap route={route} big height={330} />
      ) : (
        <p className="screen__intro">{tr('No place on the map yet: pick the cities from the suggestions.')}</p>
      )}
      <MissingNote names={route.missing.map((p) => p.name)} />
      <ol className="stops">
        {route.home && (
          <li className="stops__row">
            <span className="stops__n stops__n--home" aria-hidden="true">
              ⌂
            </span>
            <span>
              {route.home.name}{' '}
              {day(detail.trip.start_date) && (
                <small>
                  {tr('leaving')} {day(detail.trip.start_date)}
                </small>
              )}
            </span>
            <span />
          </li>
        )}
        {via(null).map((v) => (
          <li key={`v-start-${v.text}`} className="stops__via">
            <Icon name={v.icon} size={18} /> {v.text}
          </li>
        ))}
        {route.stops.map((s) => {
          const total = placeTotal(detail, s.place, viewer, 'mine')
          return (
            <Fragment key={s.place.id}>
              <li className="stops__row">
                <span className={s.at ? 'stops__n' : 'stops__n stops__n--off'} aria-hidden="true">
                  {s.n}
                </span>
                <Link to={`${base}#place-${s.place.id}`} className="stops__name">
                  {s.place.name}{' '}
                  <small>{s.place.nights ? plural(s.place.nights, 'night') : tr('nights not set')}</small>
                </Link>
                <small className="num">
                  {onlyPackage(detail, s.place.id, total)
                    ? tr('in the package')
                    : total === null
                      ? ''
                      : formatWhole(total, currency)}
                </small>
              </li>
              {via(s.place.id).map((v) => (
                <li key={`v-${s.place.id}-${v.text}`} className="stops__via">
                  <Icon name={v.icon} size={18} /> {v.text}
                </li>
              ))}
            </Fragment>
          )
        })}
        {route.home && (
          <li className="stops__row">
            <span className="stops__n stops__n--home" aria-hidden="true">
              ⌂
            </span>
            <span>
              {route.home.name}{' '}
              {day(detail.trip.end_date) ? (
                <small>
                  {tr('home')} {day(detail.trip.end_date)}
                </small>
              ) : (
                <small>{tr('home')}</small>
              )}
            </span>
            <span />
          </li>
        )}
      </ol>
      <TripFeedback tripName={detail.trip.name} />
    </Shell>
  )
}

function Shell({ tripId, children }: { tripId: string; children: React.ReactNode }) {
  const demo = useDemo()
  return (
    <div className="screen">
      <header className="screen__top">
        <Link to={demo ? demo.base : `/trips/${tripId}`} className="round-button" aria-label={tr('Back to the trip')}>
          ‹
        </Link>
        <h1 className="screen__title">{tr('The route')}</h1>
      </header>
      <div className="screen__body route-page">{children}</div>
    </div>
  )
}
