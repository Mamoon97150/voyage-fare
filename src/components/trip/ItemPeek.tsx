import { tr, trIn } from '../../lib/i18n'
import { formatWhole } from '../../lib/money'
import type { Item, TripDetail } from '../../lib/trips'
import { shortDay } from '../../lib/tripText'
import { priceOf } from './itemShared'

const KIND: Record<string, string> = {
  deposit: trIn('payment', 'Deposit'),
  balance: tr('Balance'),
  instalment: tr('Instalment'),
  payment: tr('Paid'),
}

/**
 * In the demo, tapping a line shows its details instead of the form to change it (mockup demo-v5):
 * the whole price, who it's for, who paid.
 */
export function ItemPeek({ detail, item }: { detail: TripDetail; item: Item }) {
  const currency = detail.trip.currency
  const name = (id: string | null) => detail.travellers.find((t) => t.id === id)?.name ?? null
  const price = priceOf(detail, item)
  const sharers = detail.shares.filter((s) => s.item_id === item.id && Number(s.fraction) > 0)
  const everyone = sharers.length === detail.travellers.length
  const equal = sharers.length > 0 && sharers.every((s) => Number(s.fraction) === Number(sharers[0].fraction))
  const payments = (detail.payments ?? []).filter((p) => p.item_id === item.id)

  const paid = payments.length
    ? payments
        .map((p) =>
          tr(
            '{0} {1} by {2}, {3}',
            KIND[p.kind] ?? tr('Paid'),
            formatWhole(Number(p.amount) * Number(p.rate), currency),
            p.paid_each ? tr('each') : name(p.paid_by),
            shortDay(p.paid_on),
          ),
        )
        .join(' · ')
    : item.status === 'paid'
      ? [item.paid_each ? tr('each their own share') : name(item.paid_by), item.paid_on ? shortDay(item.paid_on) : null]
          .filter(Boolean)
          .join(', ')
      : null

  return (
    <div className="item-peek">
      <dl>
        {price !== null && (
          <>
            <dt>{tr('Whole price')}</dt>
            <dd className="num">
              {item.package_id ? tr('in the package') : formatWhole(price, currency)}
              {!item.package_id && sharers.length > 0 ? tr(' for {0}', sharers.length) : ''}
            </dd>
          </>
        )}
        {sharers.length > 0 && (
          <>
            <dt>{tr('Who it’s for')}</dt>
            <dd>
              {everyone ? tr('everyone') : sharers.map((s) => name(s.traveller_id)).join(', ')}
              {equal && price !== null && !item.package_id
                ? tr(', {0} each', formatWhole(price * Number(sharers[0].fraction), currency))
                : ''}
            </dd>
          </>
        )}
        {paid && (
          <>
            <dt>{tr('Paid')}</dt>
            <dd>{paid}</dd>
          </>
        )}
        {(item.booking_ref || item.booking_link) && (
          <>
            <dt>{tr('Booking')}</dt>
            <dd>
              {item.booking_ref && `#${item.booking_ref}`}
              {item.booking_ref && item.booking_link && ' · '}
              {item.booking_link && (
                <a href={item.booking_link} target="_blank" rel="noopener noreferrer">
                  {tr('the booking ↗')}
                </a>
              )}
            </dd>
          </>
        )}
      </dl>
      <p className="hand item-peek__note">{tr('in your own notebook, this is where you’d change it')}</p>
    </div>
  )
}
