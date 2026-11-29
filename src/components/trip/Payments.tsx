import { tr, trIn } from '../../lib/i18n'
import { useState, type FormEvent } from 'react'
import { explainAuthError } from '../../lib/authForm'
import { formatMoney, parseAmount } from '../../lib/money'
import { useRate } from '../../lib/rates'
import { addPayment, deletePayment, setItemDue, type Item, type PaymentKind, type TripDetail } from '../../lib/trips'
import { isSolo, leftLine } from '../../lib/tripView'
import { localToday, shortDay } from '../../lib/tripText'
import { FormMessage } from '../AuthForm'
import { CurrencyPicker, RateField } from '../RateField'
import { useSaving } from '../../lib/useSaving'

const KINDS: { key: PaymentKind; label: string }[] = [
  { key: 'deposit', label: trIn('payment', 'Deposit') },
  { key: 'balance', label: tr('Balance') },
  { key: 'instalment', label: tr('Instalment') },
]
const KIND_WORD: Record<string, string> = {
  deposit: trIn('payment', 'Deposit'),
  balance: tr('Balance'),
  instalment: tr('Instalment'),
  payment: tr('Paid'),
}
const EACH = 'each'

/**
 * Paid in parts (mockup left-to-pay-v4, step 1): on a booked line, what's been paid (each payment,
 * who, when), what's left and by when, and "+ Add a payment". The budget already counts the full
 * price: paying only changes what's left.
 */
export function PaymentsPanel({
  detail,
  item,
  viewer,
  onChanged,
}: {
  detail: TripDetail
  item: Item
  viewer: string | null
  onChanged: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string>()
  const line = leftLine(detail, item, viewer, 'total')
  // Only booked lines take payments; a line paid in one go keeps its "Paid" (Where it stands).
  if (!line || (item.status === 'paid' && !line.hasPayments)) return null
  const currency = detail.trip.currency
  const payments = (detail.payments ?? []).filter((p) => p.item_id === item.id)
  const name = (id: string | null) => detail.travellers.find((t) => t.id === id)?.name ?? ''

  async function remove(id: string) {
    setError(undefined)
    try {
      await deletePayment(id)
      onChanged()
    } catch (e) {
      setError(explainAuthError(e as { message?: string }).message)
    }
  }

  return (
    <section className="payments" aria-label={tr('Payments')}>
      <h3 className="sheet-title">
        {tr('Payments')}{' '}
        <small className="sheet-title__note">
          {formatMoney(line.paid + line.left, currency)} {tr('in all')}
        </small>
      </h3>
      {payments.length > 0 && (
        <>
          <p className="payments__label">{tr('Paid so far')}</p>
          <ul className="payments__list">
            {payments.map((p) => (
              <li key={p.id} className="payments__row">
                <span>
                  <span className="payments__kind">
                    {p.for_payer
                      ? tr('Own bill')
                      : p.kind === 'deposit' && !isSolo(detail)
                        ? tr('Deposit for everyone')
                        : (KIND_WORD[p.kind] ?? tr('Paid'))}
                  </span>
                  <small>
                    {p.paid_each ? tr('each their own share') : name(p.paid_by)} · {shortDay(p.paid_on)}
                    {p.currency !== currency ? ` · ${formatMoney(Number(p.amount), p.currency)}` : ''}
                  </small>
                </span>
                <b className="num">
                  {formatMoney(Math.round(Number(p.amount) * Number(p.rate) * 100) / 100, currency)}
                </b>
                <button
                  type="button"
                  className="payments__remove"
                  onClick={() => void remove(p.id)}
                  aria-label={tr('Delete this payment of {0}', formatMoney(Number(p.amount), p.currency))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {line.left > 0 ? (
        <div className="payments__left">
          <span>
            {tr('Left to pay')}
            <DueDate item={item} onChanged={onChanged} />
          </span>
          <b className="num">{formatMoney(line.left, currency)}</b>
        </div>
      ) : (
        <div className="payments__left payments__left--done">
          <span>{tr('Paid in full')}</span>
          <b aria-hidden="true">✓</b>
        </div>
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <OwnBills detail={detail} item={item} viewer={viewer} onChanged={onChanged} />
      {line.left > 0 &&
        (adding ? (
          <PaymentForm
            detail={detail}
            item={item}
            viewer={viewer}
            left={line.left}
            onDone={() => {
              setAdding(false)
              onChanged()
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button type="button" className="add-row" onClick={() => setAdding(true)}>
            <span className="add-row__plus" aria-hidden="true">
              +
            </span>
            {tr('Add a payment')}
          </button>
        ))}
      <p className="hand payments__note">
        {tr('the budget already counts the full price: paying only changes what’s left')}
      </p>
    </section>
  )
}

/**
 * "Then each pays their own" (build 10, mockup money-v6 screen 5): once something was paid for
 * everyone (a deposit), each person's bill = their share − their part of it − what they paid
 * themselves. "Paid" records their own bill (it only counts against their share).
 */
function OwnBills({
  detail,
  item,
  viewer,
  onChanged,
}: {
  detail: TripDetail
  item: Item
  viewer: string | null
  onChanged: () => void
}) {
  const { busy, run } = useSaving()
  const [error, setError] = useState<string>()
  if (isSolo(detail)) return null
  const payments = (detail.payments ?? []).filter((p) => p.item_id === item.id)
  // Only after a deposit for everyone (or once someone paid their own bill): not for a line one
  // person pays in instalments.
  const deposit = payments.some((p) => !p.for_payer && p.kind === 'deposit')
  const own = payments.some((p) => p.for_payer)
  if (!deposit && !own) return null
  const commonWord = payments.every((p) => p.for_payer || p.kind === 'deposit') ? 'deposit' : tr('paid for everyone')
  const bills = (detail.bills ?? []).filter((b) => b.item_id === item.id)
  if (bills.length < 2) return null
  const currency = detail.trip.currency
  const name = (id: string | null) => detail.travellers.find((t) => t.id === id)?.name ?? ''
  const order = (id: string | null) => detail.travellers.findIndex((t) => t.id === id)
  const rows = [...bills].sort((a, b) => order(a.traveller_id) - order(b.traveller_id))

  return (
    <div className="own-bills">
      <p className="payments__label">{tr('Then each pays their own')}</p>
      <ul className="payments__list">
        {rows.map((b) => {
          const left = Number(b.left_to_pay ?? 0)
          const you = b.traveller_id === viewer
          return (
            <li key={b.traveller_id} className="payments__row">
              <span>
                <span className="payments__kind">{you ? tr('You') : name(b.traveller_id)}</span>
                <small className="num">
                  {tr('share')} {formatMoney(Number(b.share ?? 0), currency)}
                  {Number(b.common_part ?? 0) > 0
                    ? ` − ${commonWord} ${formatMoney(Number(b.common_part), currency)}`
                    : ''}
                  {Number(b.paid_own ?? 0) > 0 ? tr(' · paid {0}', formatMoney(Number(b.paid_own), currency)) : ''}
                </small>
              </span>
              <b className="num">{left > 0 ? formatMoney(left, currency) : '✓'}</b>
              {left > 0 && !detail.trip.is_demo ? (
                <button
                  type="button"
                  className="small-button"
                  disabled={busy}
                  aria-label={
                    you
                      ? tr('I paid my bill: {0}', formatMoney(left, currency))
                      : tr('{0} paid their bill: {1}', name(b.traveller_id), formatMoney(left, currency))
                  }
                  onClick={() =>
                    void run(async () => {
                      await addPayment({
                        itemId: item.id,
                        kind: 'balance',
                        amount: left,
                        paidBy: b.traveller_id,
                        each: false,
                        paidOn: localToday(),
                        forPayer: true,
                      })
                      onChanged()
                    }, setError)
                  }
                >
                  {tr('Paid')}
                </button>
              ) : (
                <span />
              )}
            </li>
          )
        })}
      </ul>
      <p className="hand payments__note">{tr('different rooms, different bills: each one is worked out for you')}</p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  )
}

/** "by 12 Sept" — tap to set or change when the balance is due. */
function DueDate({ item, onChanged }: { item: Item; onChanged: () => void }) {
  const [value, setValue] = useState(item.due_on ?? '')
  const [error, setError] = useState<string>()
  async function save(next: string) {
    setValue(next)
    setError(undefined)
    try {
      await setItemDue(item.id, next || null)
      onChanged()
    } catch (e) {
      setError(explainAuthError(e as { message?: string }).message)
    }
  }
  return (
    <label className="payments__due">
      <span className="hand">{value ? tr('by {0}', shortDay(value)) : tr('when? (optional)')}</span>
      <input
        type="date"
        className="field__input"
        value={value}
        onChange={(e) => void save(e.target.value)}
        aria-label={tr('Balance due on')}
      />
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </label>
  )
}

/** One payment: what it is, how much (any currency), the day, who paid. Says what it leaves. */
function PaymentForm({
  detail,
  item,
  viewer,
  left,
  onDone,
  onCancel,
}: {
  detail: TripDetail
  item: Item
  viewer: string | null
  left: number
  onDone: () => void
  onCancel: () => void
}) {
  const trip = detail.trip.currency
  const hasPayments = (detail.payments ?? []).some((p) => p.item_id === item.id)
  const [kind, setKind] = useState<PaymentKind>(hasPayments ? 'balance' : 'deposit')
  const [amount, setAmount] = useState('')
  const [paidOn, setPaidOn] = useState(localToday())
  const [paidBy, setPaidBy] = useState(viewer ?? detail.travellers[0]?.id ?? '')
  const { busy, run } = useSaving()
  const [error, setError] = useState<string>()
  const rate = useRate(trip, trip, 1)
  const solo = isSolo(detail)
  const id = `pay-${item.id}`
  const typed = amount.trim() ? parseAmount(amount) : null
  const inTrip = typed !== null && rate.rate !== null ? Math.round(typed * rate.rate * 100) / 100 : null
  const after = inTrip === null ? null : Math.round((left - inTrip) * 100) / 100

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (typed === null || typed <= 0) {
      setError(tr('Enter the amount paid, like 120.'))
      return
    }
    const foreign = rate.currency !== trip
    if (foreign && rate.rate === null) {
      setError(tr('What’s the rate? 1 {0} is how many {1}?', rate.currency, trip))
      return
    }
    setError(undefined)
    await run(async () => {
      await addPayment({
        itemId: item.id,
        kind,
        amount: typed,
        ...(foreign ? { currency: rate.currency, rate: rate.rate! } : {}),
        paidBy: paidBy === EACH ? null : paidBy,
        each: paidBy === EACH,
        paidOn,
      })
      onDone()
    }, setError)
  }

  return (
    <form className="add-item payment-form" onSubmit={submit} noValidate aria-label={tr('A payment')}>
      <div className="field">
        <span className="field__label" aria-hidden="true">
          {tr('What is it?')}
        </span>
        <div className="chip-grid" role="radiogroup" aria-label={tr('Kind of payment')}>
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              role="radio"
              aria-checked={kind === k.key}
              className="chip chip--pick"
              onClick={() => setKind(k.key)}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>
      <div className="row2">
        <div className="field">
          <label htmlFor={`${id}-amount`} className="field__label">
            {tr('Amount')}
          </label>
          <div className="field__box">
            <input
              id={`${id}-amount`}
              className="field__input num"
              inputMode="decimal"
              value={amount}
              placeholder={String(left)}
              onChange={(e) => setAmount(e.target.value)}
            />
            <CurrencyPicker id={`${id}-currency`} rate={rate} />
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${id}-on`} className="field__label">
            {tr('On')}
          </label>
          <input
            id={`${id}-on`}
            type="date"
            className="field__input"
            value={paidOn}
            onChange={(e) => setPaidOn(e.target.value)}
          />
        </div>
      </div>
      <RateField id={`${id}-rate`} rate={rate} amount={typed} />
      {!solo && (
        <div className="field">
          <label htmlFor={`${id}-by`} className="field__label">
            {tr('Paid by')}
          </label>
          <select id={`${id}-by`} className="field__input" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {detail.travellers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
            <option value={EACH}>{tr('Each paid their own share')}</option>
          </select>
        </div>
      )}
      {after !== null && (
        <p className="hand">
          {after <= 0 ? (
            <>
              {tr('= what was left:')} {item.name} {tr('will be')} <b>{tr('paid in full')}</b>
            </>
          ) : (
            tr('leaves {0} to pay', formatMoney(after, trip))
          )}
        </p>
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="add-item__actions">
        <button type="button" className="button button--quiet" onClick={onCancel} disabled={busy}>
          {tr('Cancel')}
        </button>
        <button type="submit" className="button button--primary" disabled={busy}>
          {busy ? tr('Adding…') : tr('Add')}
        </button>
      </div>
    </form>
  )
}
