import { tr } from '../../lib/i18n'
import { Link } from 'react-router'
import { isReadOnly } from '../../lib/demo'
import { nextUp } from '../../lib/cover'
import { formatDates, localToday, plural } from '../../lib/tripText'
import type { TripDetail } from '../../lib/trips'
import { Sketch, SketchBox, Underlined } from '../Sketch'
import { TripPicture } from '../TripPicture'
import { tripPicture } from '../../lib/pictures'

/** How many places the cover names before "+ 3 more". */
const SHOWN = 6

/**
 * The trip page's cover on a computer (mockup cover-v7, 28 Nov): its name, its dates, its places in
 * order (a tap goes there) and the next thing to settle. The sketch waits for the trips' own images.
 */
export function TripCover({ detail }: { detail: TripDetail }) {
  const { trip } = detail
  const places = [...detail.places].sort((a, b) => a.position - b.position)
  const nights = places.reduce((sum, p) => sum + p.nights, 0)
  const next = isReadOnly(detail) ? null : nextUp(detail, localToday())
  const picture = tripPicture(trip, places)
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  return (
    <SketchBox tape="mustard" className="cover" seed={12}>
      <div className="cover__text">
        <h2 className="cover__name">
          <Underlined>{trip.name}</Underlined>
        </h2>
        <p className="cover__dates">
          {[
            formatDates(trip.start_date, trip.end_date) ?? tr('Dates not decided'),
            nights > 0 && plural(nights, 'night'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <ol className="cover__route" aria-label={tr('The places')}>
          {places.slice(0, SHOWN).map((p, i) => (
            <li key={p.id}>
              <button type="button" className="cover__stop" onClick={() => goTo(`place-${p.id}`)}>
                <span className="place__pin" aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  {p.name} {p.nights > 0 && <small>{plural(p.nights, 'night')}</small>}
                </span>
              </button>
            </li>
          ))}
          {places.length > SHOWN && (
            <li>
              <button type="button" className="cover__stop" onClick={() => goTo(`place-${places[SHOWN].id}`)}>
                <small>
                  + {places.length - SHOWN} {tr('more')}
                </small>
              </button>
            </li>
          )}
        </ol>
        {next && (
          <p className="cover__next">
            {next.to === null ? (
              <span className="cover__settled">{next.text}</span>
            ) : (
              <>
                <span>{tr('next:')}</span>
                {next.to.startsWith('#') ? (
                  <button type="button" className="link-button" onClick={() => goTo((next.to as string).slice(1))}>
                    {next.text} ›
                  </button>
                ) : (
                  <Link to={next.to}>{next.text} ›</Link>
                )}
              </>
            )}
          </p>
        )}
      </div>
      {picture ? <TripPicture name={picture} /> : <Sketch name="empty-trip" width={200} />}
    </SketchBox>
  )
}

/** Where the journey starts and ends (cover-v7): "⌂ Paris, home". */
export function HomeEnd({ name, again = false }: { name: string; again?: boolean }) {
  return (
    <p className="home-end">
      <span className="place__pin" aria-hidden="true">
        ⌂
      </span>
      {name}
      {tr(', home')}
      {again && tr(' again')}
    </p>
  )
}
