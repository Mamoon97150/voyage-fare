import { tr } from '../../lib/i18n'
import { useState } from 'react'
import { deleteItem, updateTicket, type TicketMode, type TripDetail } from '../../lib/trips'
import { itemLine, MODES, ticketOf, type LegLine, type Mode } from '../../lib/tripView'
import { rowAmountText, priceInCompare, priceOf, statusWord } from './itemShared'
import { StatusForm } from './StatusForm'
import { WhoFor } from './WhoFor'
import { TicketForm } from './TicketForm'
import { Icon } from '../Icon'
import { useOnePanel } from '../../lib/useOnePanel'

/**
 * The legs sitting in one gap of the route, drawn on the paper between two place sheets.
 * A round trip shows its price on the way out; the way back says it's included (counted once).
 * Tapping a leg opens its ticket, to change or delete it.
 */
export function RouteGap({
  detail,
  legs,
  viewer,
  mode,
  onChanged,
  onOpen,
}: {
  detail: TripDetail
  legs: LegLine[]
  viewer: string | null
  mode: Mode
  onChanged: () => void
  onOpen?: () => void
}) {
  const [editing, setEditing] = useState<string | null>(null) // an item id
  useOnePanel(editing, () => setEditing(null))
  if (legs.length === 0) return null
  return (
    <ul className="legs" aria-label={tr('Travel')}>
      {legs.map(({ leg, item, roundTrip }) => {
        // The form opens where the ticket was tapped, in place of its first leg in this gap.
        if (editing === item.id && legs.find((l) => l.item.id === item.id)?.leg.id === leg.id) {
          return (
            <li key={leg.id} className="leg leg--editing">
              <TicketForm
                detail={detail}
                initial={ticketOf(detail, item, priceOf(detail, item))}
                submitLabel={tr('Save')}
                options={priceInCompare(detail, item)}
                onSubmit={async (t) => {
                  await updateTicket(item.id, t, priceInCompare(detail, item) !== undefined)
                  setEditing(null)
                  onChanged()
                }}
                onDelete={async () => {
                  await deleteItem(item.id)
                  onChanged()
                }}
                deleteName={tr('this ticket')}
                deleteNote={roundTrip ? tr('Both ways go, and its price comes out of the budget.') : undefined}
                onCancel={() => setEditing(null)}
              />
              <WhoFor detail={detail} item={item} onChanged={onChanged} />
              {detail.options.some((o) => o.item_id === item.id && o.is_chosen) && (
                <StatusForm
                  detail={detail}
                  item={item}
                  viewer={viewer}
                  onSaved={() => {
                    setEditing(null)
                    onChanged()
                  }}
                />
              )}
            </li>
          )
        }
        const isReturn = leg.leg_number === 2
        const line = itemLine(detail, item, viewer, mode)
        const dot = !line.priced ? 'dot--none' : line.confirmed ? 'dot--confirmed' : 'dot--estimated'
        const meta = [
          roundTrip
            ? isReturn
              ? tr('Included in the round trip')
              : tr('Round trip')
            : MODES[leg.mode as TicketMode]?.label,
          leg.via && tr('via {0}', leg.via),
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <li key={leg.id} className="leg">
            <button
              type="button"
              className="leg__tap"
              onClick={() => {
                // The demo can't be changed (build 7).
                if (detail.trip.is_demo) return
                setEditing(item.id)
                onOpen?.()
              }}
              aria-label={tr('Change {0} → {1}', leg.from_name, leg.to_name)}
            >
              <span className="leg__icon" aria-hidden="true">
                <Icon name={MODES[leg.mode as TicketMode]?.icon ?? 'other'} size={18} />
              </span>
              <span className="item-row__main">
                <span className="item-row__name">
                  {leg.from_name} → {leg.to_name}
                </span>
                <span className="item-row__meta">{meta}</span>
              </span>
              {!isReturn && (
                <span className="item-row__amount num">
                  <b>{rowAmountText(line, item, detail.trip.currency)}</b>
                  <span className={statusWord(item)?.className ?? 'item-row__status'}>
                    <i className={`dot ${dot}`} aria-hidden="true" /> {statusWord(item)?.text}
                  </span>
                </span>
              )}
              <span className="item-row__chev" aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
