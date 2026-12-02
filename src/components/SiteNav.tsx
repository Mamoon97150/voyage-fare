import { Link } from 'react-router'
import { useAuth } from '../lib/authContext'
import { tr } from '../lib/i18n'
import { CONTACT, DEMO_LINK, STORY_LINK } from '../lib/site'

/*
 * The public pages' bar and footer (public-v8, 1 Dec): one action, Sign up. No ☰ any more: the bar
 * has what a visitor does, the footer the rest (the sample trip, contact, privacy).
 */
export function SiteBar() {
  const { session } = useAuth()
  return (
    <header className="site-bar">
      <Link to="/" className="site-bar__brand" onClick={() => window.scrollTo({ top: 0 })}>
        <img src="/illustrations/compass.svg" width={28} height={28} alt="" />
        <span>{tr('Voyage Fare')}</span>
      </Link>
      <nav className="site-bar__acts" aria-label={tr('Voyage Fare')}>
        <Link to="/#how" className="site-bar__link site-bar__how">
          {tr('How it works')}
        </Link>
        {session ? (
          <Link to="/trips" className="button button--primary">
            {tr('Your trips ›')}
          </Link>
        ) : (
          <>
            <Link to="/sign-in" className="site-bar__link site-bar__signin">
              {tr('Sign in')}
            </Link>
            <Link to="/sign-up" className="button button--primary">
              {tr('Sign up')}
            </Link>
          </>
        )}
      </nav>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="site-foot__in">
        <Link to="/" className="site-foot__brand">
          {tr('Voyage Fare')}
        </Link>
        <nav aria-label={tr('About')}>
          <Link to="/#how">{tr('How it works')}</Link>
          <Link to={DEMO_LINK}>{tr('A sample trip')}</Link>
          {STORY_LINK && <a href={STORY_LINK}>{tr('The story behind it')}</a>}
          <a href={`mailto:${CONTACT}`}>{tr('Contact')}</a>
          <Link to="/privacy">{tr('Privacy')}</Link>
        </nav>
        <p className="hand">{tr('Made by Djamina, for trips with her sisters.')}</p>
        <p className="site-foot__small">{tr('© 2026 Voyage Fare · Made in Saint-Martin')}</p>
      </div>
    </footer>
  )
}
