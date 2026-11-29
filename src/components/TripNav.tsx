import { tr } from '../lib/i18n'
import { NavLink } from 'react-router'
import { useDemo } from '../lib/demo'
import { Icon } from './Icon'

/**
 * The bar at the bottom of a trip (mockup 1): Trip · Compare · Budget · Who paid.
 * A solo trip has nobody to settle up with, so no "Who paid" (13 Nov rule).
 */
export function TripNav({ tripId, solo }: { tripId: string; solo: boolean }) {
  // Inside the demo, its pages live under /demo (build 7); a share link's under /s/<token> (build 8).
  const demo = useDemo()
  const base = demo ? demo.base : `/trips/${tripId}`
  const shared = Boolean(demo?.share)
  const prices = demo?.share?.showPrices ?? true
  return (
    <nav className="trip-nav" aria-label={tr('Trip')}>
      <NavLink to={base} end>
        <Icon name="route" />
        {tr('Trip')}
      </NavLink>
      <NavLink to={`${base}/compare`}>
        <Icon name="compare" />
        {tr('Compare')}
      </NavLink>
      {prices && (
        <NavLink to={`${base}/budget`}>
          <Icon name="pie" />
          {tr('Budget')}
        </NavLink>
      )}
      {!solo && !shared && (
        <NavLink to={`${base}/who-paid`}>
          <Icon name="swap" />
          {tr('Who paid')}
        </NavLink>
      )}
    </nav>
  )
}
