import { tr } from '../lib/i18n'
import { NavLink } from 'react-router'
import { useAdmin } from '../lib/useAdmin'
import { Icon } from './Icon'

/**
 * The bar at the bottom of "Your trips" (build 8½, mockup menus-home-v6): Your trips · Someday · Me,
 * like the one inside a trip. A mustard dot on Me when an admin has new messages.
 */
export function HomeNav() {
  const admin = useAdmin()
  return (
    <nav className="trip-nav home-nav" aria-label={tr('Main')}>
      {/* On a computer, the menu is a column: Voyage Fare on top (16 Nov). */}
      <span className="home-nav__brand" aria-hidden="true">
        <img src="/illustrations/compass.svg" width={28} height={28} alt="" />
        {tr('Voyage Fare')}
      </span>
      <NavLink to="/trips" end>
        <Icon name="notebook" />
        {tr('Your trips')}
      </NavLink>
      <NavLink to="/someday">
        <Icon name="star" />
        {tr('Someday')}
      </NavLink>
      <NavLink to="/me" className="home-nav__me">
        <Icon name="me" />
        {tr('Me')}
        {admin && admin.fresh > 0 && <i className="home-nav__dot" aria-label={tr('{0} new for Admin', admin.fresh)} />}
      </NavLink>
    </nav>
  )
}
