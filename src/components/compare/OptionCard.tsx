import { plural } from '../../lib/tripText'
import { tr } from '../../lib/i18n'
import { formatMoney, formatWhole } from '../../lib/money'
import {
  daysMark,
  formatMinutes,
  formatWay,
  type OptionLine,
  type Way,
  type WayTime,
  isCovered,
} from '../../lib/options'
import type { Item, Place, TicketMode } from '../../lib/trips'
import { MODES } from '../../lib/tripView'
import { Underlined } from '../Sketch'
import { GluedPhoto } from '../GluedPhoto'
import { usePhoto } from '../../lib/usePhoto'
import { Icon } from '../Icon'

/**
 * One candidate on Compare, as a line of the notebook (Compare v4, 13 Nov): the trip page's row
 * with a circle in front. The circle is the Choose button; the chosen one is filled and its name
 * underlined by hand, in blue ink. Tapping the line opens it to change, like on the trip page.
 * On the right: your share, then its tag (Cheapest, +the gap, or Booked / Paid), then ♥.
 */
export function OptionCard({
  line,
  item,
  place,
  currency,
  travellers,
  roundTrip,
  onChoose,
  onFavourite,
  onEdit,
  busy,
  readOnly = false,
  rooms = [],
  focused = false,
}: {
  line: OptionLine
  item: Item
  place: Place | null
  currency: string
  travellers: number
  roundTrip: boolean
  onChoose: () => void
  onFavourite: () => void
  onEdit: () => void
  busy: boolean
  /** The demo (build 7): shown, not changed. */
  readOnly?: boolean
  /** A stay by room: "Superior 640 € · Djamina, Danielle", one per room. */
  rooms?: string[]
  /** Tapped on the stays' map: outlined. */
  focused?: boolean
}) {
  const { option, details, share, more, cheapest, fastest, minutes } = line
  const photo = usePhoto(option)
  const chosen = option.is_chosen
  const whole = option.amount === null ? null : Number(option.amount) * Number(option.rate)
  // A price in another currency shows as typed, then what it comes to in the trip's (mockup 10).
  const own = option.currency
  const foreign = own !== currency
  const mode = (details.mode ?? 'plane') as TicketMode
  const settled = chosen && (item.status === 'booked' || item.status === 'paid')
  // Covered by a package (build 6): the chosen one has no price of its own, like on the trip page.
  const covered = isCovered(item, option)

  const price = details.prices
    ? `${formatMoney(details.prices[0], own)} + ${formatMoney(details.prices[1], own)}`
    : whole !== null
      ? tr('{0} for {1}', formatMoney(foreign ? Number(option.amount) : whole, own), travellers)
      : tr('No price yet')
  const meta = [
    covered && !whole ? null : price,
    foreign && !(covered && !whole) && whole !== null ? `≈ ${formatWhole(whole, currency)}` : null,
    item.kind === 'transport' ? MODES[mode].label : null,
    rooms.length ? tr('{0} rooms', rooms.length) : null,
    item.kind === 'housing' && details.type ? tr(details.type) : null,
    item.kind === 'housing' && whole !== null && !(covered && !whole) && place?.nights
      ? tr('{0} a night', formatWhole(whole / place.nights, currency))
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <li id={`opt-${option.id}`} className={`opt${chosen ? ' opt--chosen' : ''}${focused ? ' opt--focused' : ''}`}>
      <button
        type="button"
        className="opt__pick"
        onClick={chosen || readOnly ? undefined : onChoose}
        disabled={busy || (readOnly && !chosen)}
        aria-pressed={chosen}
        aria-label={chosen ? tr('{0}: chosen', option.name) : tr('Choose {0}', option.name)}
      >
        {chosen && <span aria-hidden="true">✓</span>}
      </button>

      <button
        type="button"
        className="opt__tap"
        onClick={onEdit}
        aria-label={readOnly ? option.name : tr('Change {0}', option.name)}
      >
        {photo && <GluedPhoto src={photo} className="opt__photo" />}
        <span className="opt__name">
          {chosen ? <Underlined>{option.name}</Underlined> : option.name}
          {details.prices && <span className="opt__pill">{tr('2 one-way tickets')}</span>}
        </span>
        <span className="opt__meta num">
          {item.kind === 'transport' && <Icon name={MODES[mode].icon} size={16} />} {meta}
        </span>

        {item.kind === 'transport' && (
          <>
            <WayLine
              label={roundTrip ? tr('Out') : tr('Go')}
              way={details.out}
              time={line.out}
              fast={fastest && !roundTrip}
            />
            {line.back && <WayLine label={tr('Back')} way={details.back} time={line.back} />}
          </>
        )}

        {item.kind === 'housing' && (details.looks || details.location) && (
          <span className="opt__meta">
            {details.looks ? (
              <span className="stars" aria-label={tr('Looks {0} out of 5', details.looks)}>
                {'★'.repeat(details.looks)}
                <i>{'★'.repeat(5 - details.looks)}</i>
              </span>
            ) : null}
            {details.looks && details.location ? ' · ' : null}
            {details.location}
          </span>
        )}

        {rooms.map((r) => (
          <span key={r} className="opt__meta">
            {r}
          </span>
        ))}
        <Flags item={item} line={line} mode={mode} />
        {option.note && <span className="opt__meta opt__note">{option.note}</span>}
        {fastest && minutes !== null && roundTrip && (
          <span className="opt__meta opt__fast">
            {tr('Fastest ·')} {formatMinutes(minutes)} {tr('in all')}
          </span>
        )}
      </button>

      <span className="opt__side">
        <b className={covered ? 'opt__amount num in-package' : 'opt__amount num'}>
          {covered ? tr('in the package') : share === null ? '—' : formatWhole(share, currency)}
        </b>
        {covered ? null : settled ? (
          <span className="opt__tag opt__tag--settled">● {item.status === 'paid' ? tr('Paid') : tr('Booked')}</span>
        ) : cheapest ? (
          <span className="opt__tag opt__tag--best">{tr('Cheapest')}</span>
        ) : more ? (
          <span className="opt__tag">+{formatWhole(more, currency)}</span>
        ) : null}
        <button
          type="button"
          className={`opt__heart${option.is_favourite ? ' opt__heart--on' : ''}`}
          onClick={readOnly ? undefined : onFavourite}
          disabled={busy || readOnly}
          aria-pressed={option.is_favourite}
          aria-label={
            option.is_favourite ? tr('Not my coup de cœur: {0}', option.name) : tr('My coup de cœur: {0}', option.name)
          }
        >
          {option.is_favourite ? '♥' : '♡'}
        </button>
      </span>
    </li>
  )
}

function WayLine({ label, way, time, fast = false }: { label: string; way?: Way; time: WayTime; fast?: boolean }) {
  if (!way?.leaves && !way?.arrives && !way?.stops && !way?.via) return null
  const stops = way.stops === undefined ? null : way.stops === 0 ? tr('Direct') : plural(way.stops, 'stop')
  return (
    <span className="opt__way num">
      <span className="opt__way-label">{label}</span>
      <span className="opt__times">
        {[way.fromAirport, way.leaves].filter(Boolean).join(' ')} →{' '}
        {[way.toAirport, way.arrives].filter(Boolean).join(' ')}
        {daysMark(time)}
      </span>
      <span className={`opt__dur${fast ? ' opt__fast' : ''}`}>{formatWay(time)}</span>
      {(stops || way.via) && (
        <span className="opt__stops">{[stops, way.via && tr('via {0}', way.via)].filter(Boolean).join(' · ')}</span>
      )}
    </span>
  )
}

function Flags({ item, line, mode }: { item: Item; line: OptionLine; mode: TicketMode }) {
  const d = line.details
  const flags: [boolean | undefined, string, string][] =
    item.kind === 'transport'
      ? [
          // Trains, buses and ferries almost always include luggage (13 Nov): no bag line for them.
          ...(mode === 'plane'
            ? [[d.bag, tr('Checked bag'), tr('No checked bag')] as [boolean | undefined, string, string]]
            : []),
          [d.refundable, tr('Refundable'), tr('Not refundable')],
        ]
      : item.kind === 'housing'
        ? [
            [d.breakfast, tr('Breakfast'), tr('No breakfast')],
            [d.freeCancellation, tr('Free cancellation'), tr('No free cancellation')],
          ]
        : []
  const shown = flags.filter(([v]) => v !== undefined)
  if (!shown.length) return null
  return (
    <span className="opt__meta">
      {shown.map(([v, yes, no], i) => (
        <span key={yes}>
          {i > 0 && ' · '}
          <span className={v ? 'flag flag--yes' : 'flag flag--no'}>{v ? `✓ ${yes}` : `✗ ${no}`}</span>
        </span>
      ))}
    </span>
  )
}
