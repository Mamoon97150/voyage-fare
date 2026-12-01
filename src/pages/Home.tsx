import { tr } from '../lib/i18n'
import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { HandBar } from '../components/HandBar'
import { SiteBar, SiteFooter } from '../components/SiteNav'
import { DEMO_LINK } from '../lib/site'
import { Sketch, SketchBox, Underlined } from '../components/Sketch'
import { useAuth } from '../lib/authContext'

/**
 * The welcome page, before signing in (mockup trips-welcome-v5, 15 Nov): the palm-tree sketch, what
 * it's for, a sample trip, how it works in three small pieces of the app,
 * four short facts, and who made it.
 */
export function Home() {
  const { session } = useAuth()
  const { hash } = useLocation()
  // "How it works" from the menu or the footer: scroll to it.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }, [hash])
  return (
    <div className="page welcome-page">
      <SiteBar />

      <main>
        <div className="welcome-top">
          <section className="welcome-hero">
            <Sketch name="welcome" width={320} />
            <h1>
              {tr('Plan the trip together, and know what it')} <Underlined>{tr('really costs you')}</Underlined>.
            </h1>
            <p className="welcome-hero__lede">
              {tr(
                'A travel notebook for friends and family: compare the options, pick your coup de cœur, and everyone sees',
              )}{' '}
              <b>{tr('their own share')}</b>
              {tr(', and who paid what.')}
            </p>
            <Actions signedIn={Boolean(session)} />
          </section>
          <SampleTrip />
        </div>

        <section id="how" className="welcome-how" aria-labelledby="how-title">
          <h2 id="how-title">{tr('How it works')}</h2>
          <p className="hand welcome-how__note">{tr('three pages of the notebook')}</p>

          <Step n={1} title={tr('Compare, then choose')}>
            {tr(
              'Flights, hotels, tours: put the options side by side. Circle the one you pick, it goes in the budget.',
            )}
            <SketchBox weight="light" className="welcome-mini" seed={91}>
              <p className="welcome-mini__what">{tr('Medellín → Cartagena, your share')}</p>
              <div className="welcome-opt">
                <span className="welcome-opt__pick welcome-opt__pick--on" aria-hidden="true">
                  ✓
                </span>
                <span>
                  <Underlined>{'Avianca'}</Underlined>
                  <small>{tr('17:40 → 18:55 · checked bag')}</small>
                </span>
                <span className="welcome-opt__amount num">
                  74 €<small>+11 €</small>
                </span>
              </div>
              <div className="welcome-opt">
                <span className="welcome-opt__pick" aria-hidden="true" />
                <span>
                  LATAM
                  <small>{tr('21:05 → 22:20 · no checked bag')}</small>
                </span>
                <span className="welcome-opt__amount num">
                  63 €<small className="welcome-opt__best">{tr('Cheapest')}</small>
                </span>
              </div>
            </SketchBox>
          </Step>

          <Step n={2} title={tr('Everyone sees their share')}>
            {tr('Rooms for two, a tour for three: each person sees what')} <i>{tr('they')}</i>{' '}
            {tr('pay, in euros, even when it was priced in pesos.')}
            <SketchBox weight="light" className="welcome-mini" seed={92}>
              <div className="welcome-people">
                {[
                  ['A', '1 882 €', 'you'],
                  ['B', '1 791 €', 'Bea'],
                  ['C', '1 822 €', 'Cleo'],
                  ['E', '1 822 €', 'Eva'],
                ].map(([initial, amount, name]) => (
                  <span key={name}>
                    <span className={`avatar${name === 'you' ? ' avatar--me' : ''}`} aria-hidden="true">
                      {initial}
                    </span>
                    <b className="num">{amount}</b>
                    {name === 'you' ? tr('you') : name}
                  </span>
                ))}
              </div>
            </SketchBox>
          </Step>

          <Step n={3} title={tr('Who paid what, settled')}>
            {tr(
              'Deposits, balances, the dinner one of you paid: it works out who owes whom, in as few payments as possible.',
            )}
            <SketchBox weight="light" className="welcome-mini" seed={93}>
              <p className="welcome-owe">
                <span className="avatar" aria-hidden="true">
                  E
                </span>
                {tr('Eva pays you')}
                <b className="num">781 €</b>
              </p>
              <p className="welcome-owe">
                <span className="avatar" aria-hidden="true">
                  C
                </span>
                {tr('Cleo pays you')}
                <b className="num">661 €</b>
              </p>
            </SketchBox>
          </Step>
        </section>

        <div className="welcome-facts">
          <p>
            <b>{tr('On your phone')}</b>
            {tr('Add it to your home screen, like an app.')}
          </p>
          <p>
            <b>{tr('Any currency')}</b>
            {tr('Pesos, dollars, euros: one budget.')}
          </p>
          <p>
            <b>{tr('Invite by link')}</b>
            {tr('They join as themselves, no setup.')}
          </p>
          <p>
            <b>{tr('Packages too')}</b>
            {tr('Agency deals and what’s left to pay.')}
          </p>
        </div>

        <div className="welcome-end">
          <Actions signedIn={Boolean(session)} end />
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

function Actions({ signedIn, end = false }: { signedIn: boolean; end?: boolean }) {
  if (signedIn)
    return (
      <p className="welcome-actions">
        <Link to="/trips" className="button button--primary">
          {tr('Open your trips')}
        </Link>
      </p>
    )
  if (end)
    return (
      <div className="welcome-actions">
        <Link to={DEMO_LINK ?? '/sign-up'} className="button button--primary">
          {DEMO_LINK ? tr('Try it with a sample trip') : tr('Create my notebook')}
        </Link>
        <p className="welcome-actions__small">
          {DEMO_LINK ? (
            <>
              {tr('or')} <Link to="/sign-up">{tr('create your notebook')}</Link>
              {tr(', it’s free')}
            </>
          ) : (
            tr('It’s free.')
          )}
        </p>
      </div>
    )
  return (
    <div className="welcome-actions">
      {DEMO_LINK && (
        <Link to={DEMO_LINK} className="button button--primary">
          {tr('Try it with a sample trip')}
        </Link>
      )}
      {DEMO_LINK && <p className="hand welcome-actions__note">{tr('no sign-up to look around')}</p>}
      <Link to="/sign-up" className={`button ${DEMO_LINK ? 'button--quiet' : 'button--primary'}`}>
        {tr('Create my notebook')}
      </Link>
      {!DEMO_LINK && <p className="hand welcome-actions__note">{tr('free, and your trips stay private')}</p>}
    </div>
  )
}

/** The demo trip (Colombia & Panama; its figures are the demo’s), with the screen's one tape. */
function SampleTrip() {
  return (
    <SketchBox tape="mustard" className="welcome-sample" seed={81}>
      <p className="hand welcome-sample__label">{tr('a sample trip, 4 travellers')}</p>
      <div className="big-trip__kicker">
        <span className="countdown countdown--now">{tr('14 nights · 5 places')}</span>
        <span className="avatars" aria-label={tr('Ana (you), Bea, Cleo, Eva')}>
          {['A', 'B', 'C', 'E'].map((x) => (
            <span key={x} className={`avatar${x === 'A' ? ' avatar--me' : ''}`} aria-hidden="true">
              {x}
            </span>
          ))}
        </span>
      </div>
      <h2 className="big-trip__name">{tr('Colombia & Panama')}</h2>
      <p className="route-words">
        {['Bogotá', 'Guatapé', 'Medellín', 'Cartagena', 'Panama'].map((p, i) => (
          <span key={p}>
            {i > 0 && <i aria-hidden="true">→</i>}
            {p}
          </span>
        ))}
      </p>
      <div className="card-share">
        <div className="card-share__row">
          <span className="card-share__figure num">1 882 €</span>
          <span className="card-share__words">{tr('your share')}</span>
        </div>
        <HandBar confirmed={0.548} estimated={0.452} target={null} over={false} />
        <div className="card-share__legend num">
          <span>
            <b className="card-share__confirmed">1 031 €</b> {tr('confirmed')}
          </span>
          <span>
            <b className="card-share__estimated">851 €</b> {tr('still estimated')}
          </span>
        </div>
      </div>
    </SketchBox>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="welcome-step">
      <span className="welcome-step__n" aria-hidden="true">
        {n}
      </span>
      <div>
        <h3>{title}</h3>
        <div className="welcome-step__text">{children}</div>
      </div>
    </div>
  )
}
