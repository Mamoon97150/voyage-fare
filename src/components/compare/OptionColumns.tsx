import { tr } from '../../lib/i18n'
import type { ReactNode } from 'react'
import { formatMoney, formatWhole } from '../../lib/money'
import { daysMark, formatWay, isCovered, type OptionLine, type Way, type WayTime } from '../../lib/options'
import type { Item, Place, TicketMode } from '../../lib/trips'
import { usePhoto } from '../../lib/usePhoto'
import { MODES } from '../../lib/tripView'
import { GluedPhoto } from '../GluedPhoto'

/*
 * Compare on a computer (build 8½, mockup desktop-v6): one column per option, the same question on
 * each line, so the differences read across. The chosen one is circled in pen blue (as on the
 * phone) with a light wash down its column. Tapping a name opens it to change.
 */

type Row = { label: string; cell: (l: OptionLine) => ReactNode }

const yesNo = (v: boolean | undefined, yes: string, no: string) =>
  v === undefined ? <span className="cols__none">—</span> : v ? <span className="flag flag--yes">✓ {yes}</span> : no

const times = (w: Way | undefined, t: WayTime | null) =>
  w && (w.leaves || w.arrives) ? (
    <span className="num">
      {[w.fromAirport, w.leaves].filter(Boolean).join(' ')} → {[w.toAirport, w.arrives].filter(Boolean).join(' ')}
      {t && daysMark(t)}
      {t && t.minutes !== null && <small> · {formatWay(t)}</small>}
    </span>
  ) : (
    <span className="cols__none">—</span>
  )

function rowsFor(item: Item, place: Place | null, currency: string, roundTrip: boolean, lines: OptionLine[]): Row[] {
  const whole = (l: OptionLine) => (l.option.amount === null ? null : Number(l.option.amount) * Number(l.option.rate))
  if (item.kind === 'housing')
    return [
      // In a package there's no price for a night: no line when that's all there is (29 Nov).
      ...(lines.every((l) => isCovered(item, l.option) && !whole(l))
        ? []
        : [
            {
              label: tr('A night'),
              cell: (l: OptionLine) =>
                whole(l) !== null && place?.nights && !(isCovered(item, l.option) && !whole(l)) ? (
                  <span className="num">{formatWhole((whole(l) as number) / place.nights, currency)}</span>
                ) : (
                  <span className="cols__none">—</span>
                ),
            },
          ]),
      {
        label: tr('Where'),
        cell: (l) => l.details.location ?? <span className="cols__none">—</span>,
      },
      { label: tr('Type'), cell: (l) => l.details.type ?? <span className="cols__none">—</span> },
      {
        label: tr('Looks'),
        cell: (l) =>
          l.details.looks ? (
            <span className="stars" aria-label={tr('Looks {0} out of 5', l.details.looks)}>
              {'★'.repeat(l.details.looks)}
              <i>{'★'.repeat(5 - l.details.looks)}</i>
            </span>
          ) : (
            <span className="cols__none">—</span>
          ),
      },
      { label: tr('Breakfast'), cell: (l) => yesNo(l.details.breakfast, tr('Included'), tr('No')) },
      { label: tr('Cancel'), cell: (l) => yesNo(l.details.freeCancellation, tr('Free'), tr('No')) },
    ]
  if (item.kind === 'transport')
    return [
      { label: tr('How'), cell: (l) => MODES[(l.details.mode ?? 'plane') as TicketMode].label },
      { label: roundTrip ? tr('Out') : tr('Go'), cell: (l) => times(l.details.out, l.out) },
      ...(roundTrip ? [{ label: tr('Back'), cell: (l: OptionLine) => times(l.details.back, l.back) }] : []),
      {
        label: tr('Stops'),
        cell: (l) =>
          l.details.out?.stops === undefined ? (
            <span className="cols__none">—</span>
          ) : l.details.out.stops === 0 ? (
            tr('Direct')
          ) : (
            `${l.details.out.stops}${l.details.out.via ? ` · ${tr('via {0}', l.details.out.via)}` : ''}`
          ),
      },
      { label: tr('Bag'), cell: (l) => yesNo(l.details.bag, tr('Checked bag'), tr('No')) },
      { label: tr('Refundable'), cell: (l) => yesNo(l.details.refundable, tr('Yes'), tr('No')) },
    ]
  // The name is the place (28 Nov): nothing to repeat.
  if (item.kind === 'activity' || item.kind === 'restaurant') return []
  return [{ label: tr('Where'), cell: (l) => l.option.location_name ?? <span className="cols__none">—</span> }]
}

export function OptionColumns({
  lines,
  item,
  place,
  currency,
  roundTrip,
  focused,
  readOnly,
  busy,
  onChoose,
  onFavourite,
  onEdit,
  onFocus,
}: {
  lines: OptionLine[]
  item: Item
  place: Place | null
  currency: string
  roundTrip: boolean
  focused: string | null
  readOnly: boolean
  busy: boolean
  onChoose: (id: string) => void
  onFavourite: (id: string, on: boolean) => void
  onEdit: (id: string) => void
  onFocus: (id: string | null) => void
}) {
  const rows = rowsFor(item, place, currency, roundTrip, lines)
  const cls = (l: OptionLine) =>
    `cols__cell${l.option.is_chosen ? ' cols__cell--chosen' : ''}${focused === l.option.id ? ' cols__cell--focused' : ''}`
  return (
    <div className="cols-wrap">
      <div
        className="cols"
        role="table"
        aria-label={tr('{0}: the options side by side', item.name)}
        style={{ gridTemplateColumns: `8rem repeat(${lines.length}, minmax(11rem, 1fr))` }}
      >
        <div className="cols__label" role="columnheader" />
        {lines.map((l) => (
          <ColumnHead
            key={l.option.id}
            line={l}
            className={cls(l)}
            readOnly={readOnly}
            busy={busy}
            onChoose={() => onChoose(l.option.id)}
            onEdit={() => onEdit(l.option.id)}
            onFocus={onFocus}
          />
        ))}

        <div className="cols__label">{tr('Your share')}</div>
        {lines.map((l) => (
          <div key={l.option.id} className={cls(l)} onMouseEnter={() => onFocus(l.option.id)}>
            {isCovered(item, l.option) ? (
              <b className="in-package">{tr('in the package')}</b>
            ) : (
              <b className="cols__price num">{l.share === null ? '—' : formatWhole(l.share, currency)}</b>
            )}
            {isCovered(item, l.option) ? null : l.cheapest ? (
              <span className="opt__tag opt__tag--best">{tr('Cheapest')}</span>
            ) : l.more ? (
              <span className="opt__tag">+{formatWhole(l.more, currency)}</span>
            ) : null}
            {l.option.currency !== currency && l.option.amount !== null && !isCovered(item, l.option) && (
              <small className="cols__small">
                {formatMoney(Number(l.option.amount), l.option.currency)} {tr('in all')}
              </small>
            )}
          </div>
        ))}

        {rows.map((r) => (
          <Row key={r.label} label={r.label}>
            {lines.map((l) => (
              <div key={l.option.id} className={cls(l)} onMouseEnter={() => onFocus(l.option.id)}>
                {r.cell(l)}
              </div>
            ))}
          </Row>
        ))}

        <Row label={tr('Note')}>
          {lines.map((l) => (
            <div key={l.option.id} className={cls(l)}>
              {l.option.note ?? <span className="cols__none">—</span>}
            </div>
          ))}
        </Row>
        <Row label={tr('Link')}>
          {lines.map((l) => (
            <div key={l.option.id} className={cls(l)}>
              {l.option.link ? (
                <a href={l.option.link} target="_blank" rel="noopener noreferrer">
                  {hostOf(l.option.link)} ↗
                </a>
              ) : (
                <span className="cols__none">—</span>
              )}
            </div>
          ))}
        </Row>
        <Row label="♥">
          {lines.map((l) => (
            <div key={l.option.id} className={cls(l)}>
              <button
                type="button"
                className={`opt__heart${l.option.is_favourite ? ' opt__heart--on' : ''}`}
                onClick={readOnly ? undefined : () => onFavourite(l.option.id, !l.option.is_favourite)}
                disabled={busy || readOnly}
                aria-pressed={l.option.is_favourite}
                aria-label={
                  l.option.is_favourite
                    ? tr('Not my coup de cœur: {0}', l.option.name)
                    : tr('My coup de cœur: {0}', l.option.name)
                }
              >
                {l.option.is_favourite ? tr('♥ coup de cœur') : '♡'}
              </button>
            </div>
          ))}
        </Row>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <div className="cols__label">{label}</div>
      {children}
    </>
  )
}

function ColumnHead({
  line,
  className,
  readOnly,
  busy,
  onChoose,
  onEdit,
  onFocus,
}: {
  line: OptionLine
  className: string
  readOnly: boolean
  busy: boolean
  onChoose: () => void
  onEdit: () => void
  onFocus: (id: string | null) => void
}) {
  const { option } = line
  const photo = usePhoto(option)
  const chosen = option.is_chosen
  return (
    <div className={`${className} cols__head`} role="columnheader" onMouseEnter={() => onFocus(option.id)}>
      {photo && <GluedPhoto src={photo} className="cols__photo" />}
      <span className="cols__name">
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
          className="link-button cols__edit"
          onClick={readOnly ? undefined : onEdit}
          aria-label={readOnly ? option.name : tr('Change {0}', option.name)}
        >
          {option.name}
        </button>
      </span>
    </div>
  )
}

const hostOf = (link: string) => {
  try {
    return new URL(link).hostname.replace(/^www\./, '')
  } catch {
    return 'link'
  }
}
