import { useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { SampleCover, SampleDay, SampleSettle, SampleStays } from '../components/SamplePieces'
import { SiteBar, SiteFooter } from '../components/SiteNav'
import { Sketch } from '../components/Sketch'
import { TripPicture } from '../components/TripPicture'
import { useAuth } from '../lib/authContext'
import { tr } from '../lib/i18n'
import { DEMO_LINK } from '../lib/site'

/**
 * The welcome page (mockup public-v8, 1 Dec): a place first, one action (sign up), then how it works
 * with real pieces of the app, the sample trip on its own below, the usual questions, and the end.
 */
const QUESTIONS: [string, string][] = [
  [
    tr('Do my friends need to sign up?'),
    tr('No. Their name is enough to count their share. They only sign up if they want to open the trip and take part.'),
  ],
  [tr('Who sees what we spend?'), tr('Only the travellers you invite, and anyone you send a read-only link to.')],
  [
    tr('Does it work without internet?'),
    tr('Yes, to read a trip you’ve already opened on your phone. Changing it needs a connection.'),
  ],
  [
    tr('What if we pay in several currencies?'),
    tr('Each price keeps its own. Your share shows in the trip’s currency.'),
  ],
]

export function Home() {
  const { session } = useAuth()
  const { hash } = useLocation()
  // "How it works" from the bar or the footer: scroll to it.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }, [hash])
  const act = session ? (
    <Link to="/trips" className="button button--primary">
      {tr('Open your trips')}
    </Link>
  ) : (
    <Link to="/sign-up" className="button button--primary">
      {tr('Sign up')}
    </Link>
  )
  return (
    <div className="public">
      <SiteBar />
      <main>
        <section className="hero">
          <Sketch name="wide" width={1440} />
          <div className="hero__words">
            <p className="hand hero__kicker">{tr('a travel notebook for friends and family')}</p>
            <h1>
              {tr('Where are you')} <br />
              {tr('going next?')}
            </h1>
            <p className="hero__lede">{tr('Plan it together, and know what it really costs each of you.')}</p>
            {act}
          </div>
        </section>

        <section id="how" className="how" aria-labelledby="how-title">
          <h2 id="how-title">{tr('How it works')}</h2>
          <Step
            n={tr('1. gather')}
            title={tr('All your ideas, on one page')}
            piece={<SampleDay />}
            text={tr('Day by day: where you sleep, what you want to see, the restaurant someone told you about.')}
          />
          <Step
            n={tr('2. choose')}
            title={tr('Compare, and fall for one')}
            piece={<SampleStays />}
            text={tr('Three places to stay, side by side. Circle your coup de cœur, it goes in the budget.')}
          />
          <Step
            n={tr('3. go')}
            title={tr('Clear accounts, good friends')}
            piece={<SampleSettle />}
            text={tr('Everyone sees their own share. Who paid what is settled in a few payments.')}
          />
        </section>

        <section className="see-one" aria-labelledby="see-one-title">
          <div className="see-one__in">
            <SampleCover />
            <div>
              <h2 id="see-one-title">{tr('See one for real')}</h2>
              <p className="public__text">
                {tr(
                  'Open Colombia & Panama, a sample trip for four. Nothing you do there is saved, and you don’t need an account.',
                )}
              </p>
              <Link to={DEMO_LINK} className="button button--quiet">
                {tr('Look around a sample trip')}
              </Link>
            </div>
          </div>
        </section>

        <section className="asked" aria-labelledby="asked-title">
          <h2 id="asked-title">{tr('Before you ask')}</h2>
          <dl>
            {QUESTIONS.map(([q, a]) => (
              <div key={q}>
                <dt>{q}</dt>
                <dd>{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="and-yours">
          <h2>{tr('And yours?')}</h2>
          {act}
          <TripPicture name="andes" />
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}

function Step({ n, title, text, piece }: { n: string; title: string; text: string; piece: ReactNode }) {
  return (
    <div className="step">
      <div>
        <p className="hand">{n}</p>
        <h3>{title}</h3>
        <p className="public__text">{text}</p>
      </div>
      {piece}
    </div>
  )
}
