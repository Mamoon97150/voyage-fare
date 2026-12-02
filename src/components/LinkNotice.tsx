import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { tr } from '../lib/i18n'
import { SketchBox } from './Sketch'
import { TripPicture } from './TripPicture'

/** The compass, then the page: an invitation, or a link that doesn't work. */
export function LinkShell({ children }: { children: ReactNode }) {
  return (
    <div className="desk desk--link">
      <Link to="/" className="auth__brand">
        <img src="/illustrations/compass.svg" width={28} height={28} alt="" />
        <span>{tr('Voyage Fare')}</span>
      </Link>
      <main className="join">{children}</main>
    </div>
  )
}

/** A link that leads nowhere (any more): the same card everywhere, with one real button. */
export function LinkNotice({
  title,
  to = '/',
  action = tr('Go to Voyage Fare'),
  children,
}: {
  title: string
  to?: string
  action?: string
  children: ReactNode
}) {
  return (
    <SketchBox tape="mustard" className="join__sheet" seed={42}>
      <TripPicture name="pacific" small />
      <h1 className="join__title join__title--small">{title}</h1>
      <p className="join__meta">{children}</p>
      <Link to={to} className={`button ${to === '/' ? 'button--quiet' : 'button--primary'} button--wide`}>
        {action}
      </Link>
    </SketchBox>
  )
}
