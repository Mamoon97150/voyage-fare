import { plural } from '../lib/tripText'
import { tr } from '../lib/i18n'
import { useState, type FormEvent } from 'react'
import { FormMessage } from '../components/AuthForm'
import { Card, MoneyScreen, type MoneyPage } from '../components/MoneyScreen'
import { Sketch, SketchBox } from '../components/Sketch'
import { explainAuthError } from '../lib/authForm'
import { formatMoney, formatWhole, parseAmount } from '../lib/money'
import {
  balanceLines,
  betweenLines,
  bookedLines,
  headline,
  paidLines,
  repaymentLines,
  settleWords,
} from '../lib/moneyPages'
import { addRepayment, deleteRepayment } from '../lib/trips'
import { localToday } from '../lib/tripText'
import { useSaving } from '../lib/useSaving'

/**
 * Who paid what (build 4, mockup who-paid-v4): the answer first (owed, owe, square), the few
 * payments that settle everything, everyone's balance, what's paid, what's been paid back, and
 * what's booked but not paid yet (not in the balances until someone pays).
 */
export function WhoPaid() {
  return <MoneyScreen>{(page) => (page.solo ? <Solo /> : <Pages {...page} />)}</MoneyScreen>
}

function Solo() {
  return (
    <SketchBox tape="mustard" className="empty" seed={61}>
      <Sketch name="settled" width={220} />
      <h2 className="empty__title">{tr('Nothing to settle')}</h2>
      <p className="hand empty__note">{tr('it’s just you on this trip')}</p>
    </SketchBox>
  )
}

function Pages({ detail, money, viewer, reload }: MoneyPage) {
  // The demo can't be changed: no recording or removing repayments (build 7).
  const readOnly = detail.trip.is_demo
  const currency = detail.trip.currency
  const top = headline(detail, money, viewer)
  const paid = paidLines(detail, viewer)
  const booked = bookedLines(detail)
  const repaid = repaymentLines(detail, money, viewer)
  const paidTotal = paid.reduce((s, l) => s + (l.amount ?? 0), 0)
  const between = betweenLines(detail, money, viewer)
  const myGroup = detail.travellers.find((t) => t.id === viewer)?.pay_group_id
  const groupSize = myGroup ? detail.travellers.filter((t) => t.pay_group_id === myGroup).length : 0
  const initial = (id: string) =>
    detail.travellers
      .find((t) => t.id === id)
      ?.name.slice(0, 1)
      .toUpperCase() ?? '?'

  return (
    <>
      <SketchBox weight="strong" className="card card--hero" seed={80}>
        <p>{top.words}</p>
        {top.amount !== null && (
          <b className={`num${top.owed ? '' : ' card--hero__owe'}`}>{formatWhole(top.amount, currency)}</b>
        )}
        <span>{top.sub}</span>
      </SketchBox>

      <Card
        title={tr('To settle up')}
        small={money.settlement.length ? plural(money.settlement.length, 'payment') : undefined}
        seed={81}
      >
        {money.settlement.length === 0 ? (
          <p className="card__note">{tr('nothing to settle: everyone is square')}</p>
        ) : (
          <ul className="lines">
            {money.settlement.map((s) => (
              <SettleRow
                key={`${s.from_traveller}-${s.to_traveller}`}
                page={{ detail, money, viewer, reload }}
                from={s.from_traveller}
                to={s.to_traveller}
                groups={{ from: s.from_group, to: s.to_group }}
                amount={s.amount}
              />
            ))}
          </ul>
        )}
      </Card>

      <Card title={tr('Balances')} seed={82}>
        <ul className="lines">
          {balanceLines(detail, money).map((b) => (
            <li key={b.id} className="line line--who">
              <span className="avatars" aria-hidden="true">
                {b.members.map((m) => (
                  <span key={m} className={`avatar${m === viewer ? ' avatar--me' : ''}`}>
                    {initial(m)}
                  </span>
                ))}
              </span>
              <span>
                <span className="line__name">{b.name}</span>
                <span className="line__meta num">{b.meta}</span>
              </span>
              <span className="line__amount num">
                <b className={b.tag === 'is owed' ? 'plus' : b.tag === 'owes' ? 'minus' : undefined}>
                  {b.tag === 'settled'
                    ? formatWhole(0, currency)
                    : `${b.balance > 0 ? '+' : '−'}${formatWhole(Math.abs(b.balance), currency)}`}
                </b>
                <span className={`line__tag${b.tag === 'owes' ? ' line__tag--owe' : ' line__tag--ok'}`}>
                  {tr(b.tag)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {between.length > 0 && (
        <Card
          title={groupSize === 2 ? tr('Between you two') : tr('Inside your group')}
          small={tr('only your group sees this')}
          seed={86}
        >
          <ul className="lines">
            {between.map((l) => (
              <BetweenRow key={`${l.from}-${l.to}`} page={{ detail, money, viewer, reload }} line={l} />
            ))}
          </ul>
        </Card>
      )}

      <Card title={tr('Paid so far')} total={paid.length ? formatWhole(paidTotal, currency) : undefined} seed={83}>
        {paid.length === 0 ? (
          <p className="card__note">{tr('nothing paid yet: mark a line paid where it stands')}</p>
        ) : (
          <ul className="lines">
            {paid.map((l) => (
              <li key={l.id} className="line">
                <span>
                  <span className="line__name">{l.name}</span>
                  <span className="line__meta num">{l.meta}</span>
                </span>
                <b className="line__amount num">{formatWhole(l.amount, currency)}</b>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={tr('Paid back')} seed={84}>
        {repaid.length === 0 ? (
          <p className="card__note">{tr('nothing yet')}</p>
        ) : (
          <ul className="lines">
            {repaid.map((r) => (
              <li key={r.id} className="line">
                <span>
                  <span className="line__name">{r.words}</span>
                  <span className="line__meta">{r.meta}</span>
                </span>
                <span className="line__amount num">
                  <b>{formatMoney(r.amount, currency)}</b>
                  {!readOnly && (
                    <button
                      type="button"
                      className="link-button line__undo"
                      onClick={() => void deleteRepayment(r.id).then(reload)}
                      aria-label={tr('Remove: {0}, {1}', r.words, formatMoney(r.amount, currency))}
                    >
                      {tr('Remove')}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <RepaymentForm page={{ detail, money, viewer, reload }} />
      </Card>

      <Card title={tr('Booked, not paid yet')} small={tr('not in the balances')} dashed seed={85}>
        {booked.length === 0 ? (
          <p className="card__note">{tr('nothing: everything booked is paid')}</p>
        ) : (
          <ul className="lines">
            {booked.map((l) => (
              <li key={l.id} className="line">
                <span className="line__name">{l.name}</span>
                <b className="line__amount num">{formatWhole(l.amount, currency)}</b>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}

type Ctx = Pick<MoneyPage, 'detail' | 'money' | 'viewer' | 'reload'>

/** One of the payments that settle everything; "Paid back" records it, after one check. */
function SettleRow({
  page,
  from,
  to,
  groups,
  amount,
}: {
  page: Ctx
  from: string
  to: string
  groups?: { from?: string | null; to?: string | null }
  amount: number
}) {
  const { detail, viewer, reload } = page
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()
  const words = settleWords(detail, from, to, viewer, groups)
  const fromName = detail.travellers.find((t) => t.id === from)?.name ?? ''
  const currency = detail.trip.currency

  async function record() {
    setError(undefined)
    try {
      await addRepayment({ tripId: detail.trip.id, from, to, amount, paidOn: localToday() })
      reload()
    } catch (e) {
      setError(explainAuthError(e as { message?: string }).message)
    }
  }

  return (
    <li className="line line--who">
      <span className="avatar" aria-hidden="true">
        {fromName.slice(0, 1).toUpperCase()}
      </span>
      <span>
        <span className="line__name">{words}</span>
        {page.detail.trip.is_demo ? null : asking ? (
          <span className="line__ask">
            <span className="line__meta">
              {tr('Record')} {formatMoney(amount, currency)} {tr('paid back today?')}
            </span>
            <button type="button" className="small-button small-button--yes" onClick={() => void record()}>
              {tr('Yes, record it')}
            </button>
            <button type="button" className="small-button" onClick={() => setAsking(false)}>
              {tr('Not yet')}
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="small-button"
            onClick={() => setAsking(true)}
            aria-label={tr('Paid back: {0}', words)}
          >
            {tr('Paid back')}
          </button>
        )}
        {error && <FormMessage tone="error">{error}</FormMessage>}
      </span>
      <b className="line__amount num">{formatMoney(amount, currency)}</b>
    </li>
  )
}

/** "You owe Danielle 40 €: she paid your massage" — inside a group; "Paid back" records it. */
function BetweenRow({ page, line }: { page: Ctx; line: ReturnType<typeof betweenLines>[number] }) {
  const { detail, reload } = page
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const currency = detail.trip.currency
  return (
    <li className="line">
      <span>
        <span className="line__name">{line.words}</span>
        {line.why && <span className="line__meta">{line.why}</span>}
        {!detail.trip.is_demo && (
          <button
            type="button"
            className="small-button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await addRepayment({
                  tripId: detail.trip.id,
                  from: line.from,
                  to: line.to,
                  amount: line.amount,
                  paidOn: localToday(),
                })
                reload()
              }, setError)
            }
            aria-label={tr('Paid back: {0}', line.words)}
          >
            {tr('Paid back')}
          </button>
        )}
        {error && <FormMessage tone="error">{error}</FormMessage>}
      </span>
      <b className="line__amount num">{formatMoney(line.amount, currency)}</b>
    </li>
  )
}

/** Any repayment, not only the suggested ones: who, to whom, how much, when (SR-8: main currency). */
function RepaymentForm({ page }: { page: Ctx }) {
  const { detail, viewer, reload } = page
  const [open, setOpen] = useState(false)
  const others = detail.travellers.filter((t) => t.id !== viewer)
  const [from, setFrom] = useState(others[0]?.id ?? '')
  const [to, setTo] = useState(viewer ?? detail.travellers[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [paidOn, setPaidOn] = useState(localToday)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const currency = detail.trip.currency

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = parseAmount(amount)
    if (from === to) return setError(tr('Someone pays someone else back.'))
    if (value === null || value <= 0) return setError(tr('How much? Like 67 or 1 060,50.'))
    setError(undefined)
    await run(async () => {
      await addRepayment({ tripId: detail.trip.id, from, to, amount: value, paidOn, note: note.trim() || null })
      setOpen(false)
      setAmount('')
      setNote('')
      reload()
    }, setError)
  }

  if (page.detail.trip.is_demo) return null
  if (!open) {
    return (
      <button type="button" className="add-row" onClick={() => setOpen(true)}>
        <span className="add-row__plus" aria-hidden="true">
          +
        </span>
        {tr('Record a repayment')}
      </button>
    )
  }
  const pick = (id: string, value: string, set: (v: string) => void, label: string) => (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <select id={id} className="field__input" value={value} onChange={(e) => set(e.target.value)}>
        {detail.travellers.map((t) => (
          <option key={t.id} value={t.id}>
            {t.id === viewer ? tr('{0} (you)', t.name) : t.name}
          </option>
        ))}
      </select>
    </div>
  )
  return (
    <form className="repay-form" onSubmit={submit} aria-label={tr('Record a repayment')}>
      <div className="row2">
        {pick('repay-from', from, setFrom, tr('Who paid back'))}
        {pick('repay-to', to, setTo, tr('To whom'))}
      </div>
      <div className="row2">
        <div className="field">
          <label htmlFor="repay-amount" className="field__label">
            {tr('How much')}
          </label>
          <div className="field__box">
            <input
              id="repay-amount"
              className="field__input num"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <span className="field__unit">{currency}</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor="repay-on" className="field__label">
            {tr('On')}
          </label>
          <input
            id="repay-on"
            type="date"
            className="field__input"
            value={paidOn}
            onChange={(e) => setPaidOn(e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="repay-note" className="field__label">
          {tr('Note')}
        </label>
        <input
          id="repay-note"
          className="field__input"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={tr('Bank transfer, cash…')}
        />
      </div>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div className="add-item__actions">
        <button type="button" className="button button--quiet" onClick={() => setOpen(false)}>
          {tr('Cancel')}
        </button>
        <button type="submit" className="button button--primary" disabled={busy}>
          {busy ? tr('Saving…') : tr('Record it')}
        </button>
      </div>
    </form>
  )
}
