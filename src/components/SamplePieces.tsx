import type { ReactNode } from 'react'
import { tr } from '../lib/i18n'
import { Icon } from './Icon'
import { SketchBox, Underlined } from './Sketch'
import { TripPicture } from './TripPicture'

/*
 * Pieces of the app on the welcome page (public-v8): the demo's own figures, in the app's own styles,
 * so they change look with it. To look at, not to touch: hidden from screen readers, the words beside
 * them say the same. If the demo's figures change, so do these.
 */
function Piece({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`sample ${className}`} aria-hidden="true">
      {children}
    </div>
  )
}

function Row({
  dot,
  name,
  meta,
  amount,
  tag,
}: {
  dot: string
  name: string
  meta: string
  amount: string
  tag?: string
}) {
  return (
    <div className="item-row">
      <div className="item-row__tap">
        <i className={`dot ${dot}`} />
        <span className="item-row__main">
          <span className="item-row__name">{name}</span>
          <span className="item-row__meta">{meta}</span>
        </span>
        <span className="item-row__amount num">
          <b>{amount}</b>
          {tag && <span className="sample__paid">{tag}</span>}
        </span>
        <span className="item-row__chev">›</span>
      </div>
    </div>
  )
}

export function SampleDay() {
  return (
    <Piece>
      <SketchBox weight="light" className="sample__sheet" seed={22}>
        <p className="sample__place">
          <span className="place__pin">1</span>
          <b>Bogotá</b> <small>{tr('2 nights')}</small>
          <b className="num sample__end">116 €</b>
        </p>
        <p className="item-group__label">{tr('STAY')}</p>
        <Row dot="dot--confirmed" name="Grand Hyatt Bogotá" meta={tr('4 – 6 Sept')} amount="109 €" tag={tr('Paid')} />
        <p className="item-group__label">
          {tr('Day 2 · Sun 5 Sept')}
          <span className="map-toggle">
            <Icon name="pin" size={16} /> {tr('Map · {0}', 2)}
          </span>
        </p>
        <Row dot="dot--estimated" name="La Puerta Falsa" meta={tr('Lunch · ajiaco and tamales')} amount="7 €" />
        <Row dot="dot--estimated" name="Museo Botero" meta={tr('Activities')} amount={tr('Free')} />
      </SketchBox>
    </Piece>
  )
}

const STAYS = [
  ['Casa Jardín', 3, tr('Quiet, 15 min from the centre'), '115 €', tr('Cheapest')],
  ['Loft Provenza', 4, tr('Lively street, noisy at night'), '135 €', '+20 €'],
  ['Hotel Los Balcones', 5, tr('In El Poblado, close to everything'), '155 €', '+40 €'],
] as const

export function SampleStays() {
  return (
    <Piece>
      <SketchBox weight="light" className="sample__sheet" seed={41}>
        <p className="sample__title">
          Medellín <span className="hand">{tr('4 nights')}</span>
        </p>
        {STAYS.map(([name, looks, where, share, tag], i) => (
          <div key={name} className="sample__stay">
            <span className="sample__ring" />
            <span>
              <b>{name}</b>
              <small>
                <span className="stars">
                  {'★'.repeat(looks)}
                  <i>{'★'.repeat(5 - looks)}</i>
                </span>{' '}
                · {where}
              </small>
            </span>
            <span className="num sample__share">
              <b>{share}</b>
              <small className={i === 0 ? 'sample__best' : undefined}>{tag}</small>
            </span>
            <span className={`sample__heart${i === 2 ? ' sample__heart--on' : ''}`}>{i === 2 ? '♥' : '♡'}</span>
          </div>
        ))}
      </SketchBox>
    </Piece>
  )
}

export function SampleSettle() {
  return (
    <Piece>
      <SketchBox weight="light" className="sample__sheet" seed={81}>
        <p className="sample__title">
          {tr('To settle up')} <small>{tr('3 payments')}</small>
        </p>
        {(
          [
            ['E', tr('Eva pays you'), '781 €'],
            ['C', tr('Cleo pays you'), '661 €'],
            ['B', tr('Bea pays you'), '17 €'],
          ] as const
        ).map(([initial, words, amount]) => (
          <p key={initial} className="sample__owe">
            <span className="avatar">{initial}</span>
            {words}
            <b className="num sample__end">{amount}</b>
          </p>
        ))}
      </SketchBox>
    </Piece>
  )
}

/** The sample trip's cover, with the page's one tape. */
export function SampleCover() {
  return (
    <Piece>
      <SketchBox tape="mustard" className="sample__cover" seed={12}>
        <div>
          <p className="cover__name">
            <Underlined>{tr('Colombia & Panama')}</Underlined>
          </p>
          <p className="cover__dates">{tr('4 – 18 Sept 2027 · 14 nights')}</p>
          <ol>
            {['Bogotá', 'Guatapé', 'Medellín', tr('Cartagena'), 'Panama City'].map((p, i) => (
              <li key={p}>
                <span className="place__pin">{i + 1}</span> {p}
              </li>
            ))}
          </ol>
        </div>
        <TripPicture name="colonial" />
      </SketchBox>
    </Piece>
  )
}
