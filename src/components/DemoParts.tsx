import { tr } from '../lib/i18n'
import { Link } from 'react-router'
import { demoDefault, useDemo } from '../lib/demo'
import type { TripDetail } from '../lib/trips'
import { SketchBox } from './Sketch'

// Pieces of the demo trip's pages (build 7, step 3, mockup demo-v5).

/** The note clipped at the top of every demo page (or shared trip's page), with "See it as …". */
export function DemoStrip({ detail }: { detail: TripDetail }) {
  const demo = useDemo()
  if (!demo || !detail.trip.is_demo) return null
  const current = demo.seeAs ?? demoDefault(detail)
  const travellers = [...detail.travellers].sort((a, b) => a.position - b.position)
  return (
    <aside className="demo-strip" aria-label={demo.share ? tr('Shared with you') : tr('Demo')}>
      {demo.share ? (
        <p>
          <b className="demo-strip__kicker">{tr('Shared with you · read-only')}</b>
          {tr('A trip planned on Voyage Fare.')}
        </p>
      ) : (
        <p>
          <b className="demo-strip__kicker">{tr('Demo')}</b>
          {tr('Based on a real trip, still being planned. Look around: nothing you do here is saved.')}
        </p>
      )}
      <Link to={demo.share ? '/' : '/sign-up'} className="demo-strip__make">
        {demo.share ? tr('Plan mine ›') : tr('Make my own ›')}
      </Link>
      {travellers.length > 1 && (
        <div className="demo-strip__who" role="radiogroup" aria-label={tr('See it as')}>
          <span>{tr('See it as')}</span>
          {travellers.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              className="chip"
              aria-checked={current === t.id}
              onClick={() => demo.setSeeAs(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}

/** At the bottom of every demo page: "Your turn?" → create a notebook. */
export function YourTurn({ detail }: { detail: TripDetail }) {
  if (!detail.trip.is_demo) return null
  return (
    <SketchBox tape="mustard" className="your-turn" seed={42}>
      <h2>{tr('Your turn?')}</h2>
      <p>{tr('Start your own notebook: your trip, your people, each with their share. It’s free.')}</p>
      <Link to="/sign-up" className="button button--primary">
        {tr('Create my notebook')}
      </Link>
      <Link to="/" className="your-turn__back">
        {tr('Back to the welcome page')}
      </Link>
    </SketchBox>
  )
}

/** In the demo, a name instead of "you": "Ana’s share". */
export function demoShare(detail: TripDetail, viewer: string | null): string | undefined {
  const name = detail.travellers.find((t) => t.id === viewer)?.name
  return name ? tr('{0}’s share', name) : undefined
}
