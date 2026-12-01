import { tr } from '../lib/i18n'
import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { asOf, timeWords } from '../lib/asOf'
import { TRIPS, tripKey } from '../lib/tripCache'
import { useInstallCard, useOnline } from '../lib/pwa'
import { Sketch, SketchBox } from './Sketch'
import { Icon } from './Icon'

/*
 * The app on the phone (build 7 step 5, mockup pwa-v5, 15 Nov): "Keep it on your phone",
 * the "Offline" note, and the page shown when there's no connection at all.
 */

/**
 * At the top of Your trips, once there's a trip, in the browser only. Android: one button.
 * iPhone: the two steps in Safari (Apple allows no button). "Not now" hides it for a month.
 */
export function InstallCard() {
  const { card, notNow, install } = useInstallCard()
  if (!card) return null
  return (
    <SketchBox weight="light" dashed className="install-card" seed={21}>
      <span className="app-icon" aria-hidden="true">
        <img src="/illustrations/compass.svg" alt="" />
      </span>
      <span>
        <h2 className="install-card__title">{tr('Keep it on your phone')}</h2>
        <p className="install-card__lead">
          {tr('One tap from your home screen, full screen, like an app. Free, nothing to download from a store.')}
        </p>
      </span>
      {card === 'ios' && (
        <div className="install-card__ios">
          <b>{tr('On iPhone:')}</b>
          <ol>
            <li>
              {tr('tap')}{' '}
              <span className="install-card__sym" aria-label={tr('the Share button')}>
                <Icon name="share" size={16} plain />
              </span>{' '}
              {tr('Share at the bottom of Safari,')}
            </li>
            <li>
              {tr('then')} <b>{tr('Add to Home Screen')}</b>.
            </li>
          </ol>
        </div>
      )}
      <div className="install-card__actions">
        <button type="button" className="button button--quiet" onClick={notNow}>
          {tr('Not now')}
        </button>
        {card === 'button' && (
          <button type="button" className="button button--primary" onClick={() => void install()}>
            {tr('Add to home screen')}
          </button>
        )}
      </div>
    </SketchBox>
  )
}

/** What's on screen: one trip, or Your trips. Null on the other pages. */
function keyOnScreen(pathname: string): string | null {
  if (/^\/trips\/?$/.test(pathname)) return TRIPS
  const trip = /^\/trips\/([^/]+)/.exec(pathname)?.[1]
  return trip && trip !== 'new' && trip !== 'import' ? tripKey(undefined, trip) : null
}

/** Lost the connection: what's on screen stays, a note says changes have to wait. */
export function OfflineStrip() {
  const online = useOnline()
  const key = keyOnScreen(useLocation().pathname)
  // Read-only while offline (build 10): the add / save buttons are greyed out (phone-app.css).
  useEffect(() => {
    document.body.classList.toggle('is-offline', !online)
    return () => document.body.classList.remove('is-offline')
  }, [online])
  if (online) return null
  const at = key ? asOf(key) : null
  return (
    <p className="offline-strip" role="status">
      <b>{tr('● Offline · read only.')}</b>{' '}
      {at
        ? key === TRIPS
          ? tr('Your trips as of {0}. Changes need a connection.', timeWords(at))
          : tr('This trip as of {0}. Changes need a connection.', timeWords(at))
        : tr('You’re seeing your trips as last opened. Changes need a connection.')}
    </p>
  )
}

/** Opened with no connection at all: say so, and try again, instead of an empty page. */
export function NoConnection({ onRetry }: { onRetry: () => void }) {
  return (
    <SketchBox weight="light" className="empty no-connection">
      <Sketch name="no-trips" width={200} />
      <h2 className="empty__title">{tr('No connection')}</h2>
      <p className="empty__lead">
        {tr('Your trips need the internet to open. They’ll be here as soon as you’re back online.')}
      </p>
      <button type="button" className="button button--primary" onClick={onRetry}>
        {tr('Try again')}
      </button>
    </SketchBox>
  )
}
