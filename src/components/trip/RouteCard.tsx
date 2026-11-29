import { tr } from '../../lib/i18n'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { hasMap, routeOf, routeSummary } from '../../lib/route'
import type { TripDetail } from '../../lib/trips'
import { RouteMap } from '../RouteMap'
import { tripBase } from '../../lib/demo'
import { SketchBox } from '../Sketch'

/** The small route map on the trip page, between the budget and the places. */
export function RouteCard({ detail }: { detail: TripDetail }) {
  const route = useMemo(() => routeOf(detail), [detail])
  if (!hasMap(route)) return null
  return (
    <section className="route-card" aria-labelledby="route-title">
      <SketchBox weight="light" className="route-card__sheet" seed={51}>
        <header className="route-card__head">
          <h2 id="route-title">{tr('The route')}</h2>
          <Link to={`${tripBase(detail.trip)}/route`}>{tr('Open the map ›')}</Link>
        </header>
        <RouteMap route={route} height={180} />
        <p className="route-card__note">{routeSummary(route)}</p>
        <MissingNote names={route.missing.map((p) => p.name)} />
      </SketchBox>
    </section>
  )
}

/** "Guatapé isn't on the map: pick it from the suggestions in Edit." */
export function MissingNote({ names }: { names: string[] }) {
  if (names.length === 0) return null
  return (
    <p className="route-card__missing">
      <span className="dot-todo" aria-hidden="true" />
      {names.length === 1
        ? tr('{0} isn’t on the map: pick it from the suggestions in Edit', names[0])
        : tr(
            '{0} and {1} aren’t on the map: pick them from the suggestions in Edit',
            names.slice(0, -1).join(', '),
            names[names.length - 1],
          )}
    </p>
  )
}
