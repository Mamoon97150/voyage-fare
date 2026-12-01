import { plural } from '../lib/tripText'
import { tr } from '../lib/i18n'
import { tripBase } from '../lib/demo'
import { Link } from 'react-router'
import { HandBar } from '../components/HandBar'
import { Card, MoneyScreen } from '../components/MoneyScreen'
import { formatWhole } from '../lib/money'
import { shortDay } from '../lib/tripText'
import { cashTotal, categoryLines, everyoneLines, leftToPayLines, notCounted, placeLines } from '../lib/moneyPages'

/**
 * Budget (build 4, mockup budget-v4): the notebook's last page. One card per section, like the
 * places on the trip page: by category, by place, everyone's share, and what isn't counted yet.
 */
export function Budget() {
  return (
    <MoneyScreen>
      {({ detail, money, viewer, mode, solo }) => {
        const currency = detail.trip.currency
        const cats = categoryLines(detail, money, viewer, mode)
        const scale = Math.max(1, ...cats.map((c) => c.amount ?? 0))
        const { lines: places, untied, packages } = placeLines(detail, viewer, mode)
        const figure =
          mode === 'mine' && viewer
            ? detail.travellerShares.find((s) => s.traveller_id === viewer)?.share_current
            : detail.budget?.current_total
        const whose = solo ? tr('the trip') : mode === 'mine' ? tr('your share') : tr('whole trip')
        const missing = notCounted(detail)
        const cash = cashTotal(detail, viewer, mode)
        const left = leftToPayLines(detail, viewer, mode)
        return (
          <>
            {left.lines.length > 0 && <LeftToPayCard left={left} currency={currency} whose={whose} />}
            <Card
              title={tr('By category')}
              small={whose}
              total={formatWhole(figure === null || figure === undefined ? null : Number(figure), currency)}
              seed={71}
            >
              {cats.length === 0 ? (
                <p className="card__note">{tr('nothing priced yet')}</p>
              ) : (
                <ul className="lines">
                  {cats.map((c) => (
                    <li key={c.key} className="line">
                      <span>
                        <span className="line__name">
                          <i className={`cat-dot cat-dot--${c.key}`} aria-hidden="true" />
                          {c.name}
                        </span>
                        {c.meta && <span className="line__meta">{c.meta}</span>}
                        {!c.word && (c.amount ?? 0) > 0 && (
                          <span className="line__bar">
                            <HandBar
                              confirmed={c.confirmed / scale}
                              estimated={c.estimated / scale}
                              target={null}
                              over={false}
                              bare
                            />
                          </span>
                        )}
                      </span>
                      <b className="line__amount num">{c.word ?? formatWhole(c.amount, currency)}</b>
                    </li>
                  ))}
                </ul>
              )}
              {cash > 0 && (
                <p className="card__note">
                  {formatWhole(cash, currency)} {tr('of it in cash')}
                </p>
              )}
            </Card>

            {places.length > 0 && (
              <Card title={tr('By place')} small={whose} seed={72}>
                <ul className="lines">
                  {places.map((p) => (
                    <li key={p.key} className="line">
                      <span>
                        <span className="line__name">{p.name}</span>
                        {p.meta && <span className="line__meta">{p.meta}</span>}
                      </span>
                      <b className="line__amount num">{p.word ?? formatWhole(p.amount ?? 0, currency)}</b>
                    </li>
                  ))}
                </ul>
                {packages > 0 && (
                  <p className="card__note">
                    + {formatWhole(packages, currency)} {tr('package, for the whole trip')}
                  </p>
                )}
                {untied > 0 && (
                  <p className="card__note">
                    + {formatWhole(untied, currency)} {tr('not tied to a place')}
                  </p>
                )}
              </Card>
            )}

            {!solo && (
              <Card
                title={tr('Everyone’s share')}
                small={tr('the whole trip')}
                total={formatWhole(
                  detail.budget?.current_total === null || detail.budget?.current_total === undefined
                    ? null
                    : Number(detail.budget.current_total),
                  currency,
                )}
                seed={73}
              >
                <ul className="lines">
                  {everyoneLines(detail, viewer).map((t) => (
                    <li key={t.id} className="line line--who">
                      <span className={`avatar${t.id === viewer ? ' avatar--me' : ''}`} aria-hidden="true">
                        {t.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span>
                        <span className="line__name">{t.name}</span>
                        {t.meta && <span className="line__meta">{t.meta}</span>}
                      </span>
                      <b className="line__amount num">{formatWhole(t.amount, currency)}</b>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {missing.length > 0 && (
              <Card title={tr('Not counted yet')} small={tr('{0} without a price', missing.length)} dashed seed={74}>
                <p className="card__note">{missing.join(' · ')}</p>
                <Link to={`${tripBase(detail.trip)}/compare`} className="quiet-link">
                  {tr('Price them in Compare ›')}
                </Link>
              </Card>
            )}
          </>
        )
      }}
    </MoneyScreen>
  )
}

/** "What's left to pay" (mockup left-to-pay-v4, step 3): soonest first; a late one gets the mustard dot. */
function LeftToPayCard({
  left,
  currency,
  whose,
}: {
  left: ReturnType<typeof leftToPayLines>
  currency: string
  whose: string
}) {
  return (
    <Card title={tr('What’s left to pay')} small={whose} seed={70}>
      <div className="left-total">
        <p>{tr('Still to pay')}</p>
        <b className="num">{formatWhole(left.total, currency)}</b>
        <span>
          {tr('on {0}', plural(left.lines.length, 'line'))}
          {left.late ? tr(' · {0} late', left.late) : ''}
        </span>
      </div>
      <ul className="lines">
        {left.lines.map((l) => {
          const late = l.dueIn !== null && l.dueIn < 0
          return (
            <li key={l.id} className="line">
              <span>
                <span className="line__name">
                  {late && <span className="dot-todo" aria-hidden="true" />}
                  {l.name}
                </span>
                <span className="line__meta">
                  {l.due ? (
                    late ? (
                      <>
                        {tr('was due')} <span className="circled">{shortDay(l.due)}</span>
                      </>
                    ) : (
                      tr('by {0}', shortDay(l.due))
                    )
                  ) : (
                    tr('no date')
                  )}
                </span>
                {late && <span className="left-late">{tr('↑ late: pay it or change the date')}</span>}
              </span>
              <b className="line__amount num">{formatWhole(l.amount, currency)}</b>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
