import { StatsChoice } from '../components/StatsChoice'
import { statsReady } from '../lib/stats'
import { useEffect } from 'react'
import { SketchBox } from '../components/Sketch'
import { SiteBar, SiteFooter } from '../components/SiteNav'
import { currentLang } from '../lib/i18n'
import { CONTACT } from '../lib/site'

/**
 * Privacy, in plain words (mockup menus-v5, 15 Nov). Needed since we keep the emails of people in
 * Europe (GDPR). Change the date below whenever the content changes.
 */
export function Privacy() {
  // Opened from the footer, at the bottom of a long page: start at the top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className="page welcome-page">
      <SiteBar />
      <main className="privacy">{currentLang() === 'fr' ? <French /> : <English />}</main>
      <SiteFooter />
    </div>
  )
}

function English() {
  return (
    <>
      <h1>Privacy</h1>
      <p className="privacy__lede">
        In plain words. Last changed{' '}
        {statsReady() ? '1 December 2026 (anonymous numbers)' : '29 November 2026 (who helps us)'}.
      </p>
      <SketchBox weight="light" className="privacy__sheet" seed={35}>
        <h2>What we keep</h2>
        <ul>
          <li>Your email, your first name and your password (scrambled: nobody can read it, us included).</li>
          <li>Your trips: places, prices, who paid what, and the names you give your travellers.</li>
        </ul>
        <h2>Why</h2>
        <p>Only to run your notebook. No ads, nothing sold, nobody followed.</p>
        <h2>Who helps us</h2>
        <ul>
          <li>Supabase keeps the data, on servers in Paris.</li>
          <li>Vercel serves the website.</li>
          <li>Resend sends our emails (confirm your email, a new password).</li>
          <li>Cloudflare runs the “not a robot” check when you sign in.</li>
          <li>
            Anthropic (Claude) reads the text you ask it to read (“Read it for me”, a booking email), only then. It
            isn’t used to train their AI. We keep how many readings there were, never the text.
          </li>
          <li>
            Photon (komoot) looks for places: it gets what you type in a place or name field, as you type, and the area
            of your trip. Google Maps does too, when you ask for it or when Photon finds nothing for a “Where”; it gets
            that through our server, never your name or your email.
          </li>
          <li>OpenFreeMap draws the maps. When it can’t, OpenStreetMap does.</li>
          <li>ExchangeRate-API gives the day’s rates. It only gets the currency.</li>
          <li>
            Have I Been Pwned checks that a new password hasn’t leaked: it gets a scrap of its scrambled form, never the
            password.
          </li>
          {statsReady() && (
            <li>
              PostHog, on servers in Europe, counts anonymous visits: which kind of page is opened and a few steps (an
              account or a trip created, a place or an option added or chosen, something paid, an invitation, a shared
              link, feedback). Never your name, your email, your trips or what you type. No cookie: a random number for
              the visit, forgotten when you close or reload the page. The numbers are kept for a year or so.
            </li>
          )}
          <li>
            Your phone contacts Photon, the maps, the rates
            {statsReady() ? ', the password check and PostHog' : ' and the password check'} directly, so they see its
            internet address (IP), like any website.
          </li>
        </ul>
        <h2>Your choices</h2>
        <ul>
          <li>Delete your account any time, in Account: your trips go with it.</li>
          <li>
            A question, or want a copy of your data? Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
          </li>
        </ul>
        {statsReady() && <StatsChoice />}
        <h2>Who sees what</h2>
        <p>
          Your trips are seen only by the travellers you invite. Voyage Fare’s admins can see your first name, your
          email, when you joined and how many trips you have, to run the service and answer you, never what’s in your
          trips. Feedback you send goes to the admins, with the page you were on and your phone and browser.
        </p>
        <h2>Who’s behind it</h2>
        <p>Voyage Fare is made by Djamina, an independent maker in Saint-Martin.</p>
      </SketchBox>
    </>
  )
}

function French() {
  return (
    <>
      <h1>Confidentialité</h1>
      <p className="privacy__lede">
        Avec des mots simples. Dernier changement :{' '}
        {statsReady() ? '1er décembre 2026 (des chiffres anonymes)' : '29 novembre 2026 (qui nous aide)'}.
      </p>
      <SketchBox weight="light" className="privacy__sheet" seed={35}>
        <h2>Ce qu’on garde</h2>
        <ul>
          <li>Ton e-mail, ton prénom et ton mot de passe (brouillé : personne ne peut le lire, nous non plus).</li>
          <li>Tes voyages : les lieux, les prix, qui a payé quoi, et les noms que tu donnes à tes voyageurs.</li>
        </ul>
        <h2>Pourquoi</h2>
        <p>Seulement pour faire marcher ton carnet. Pas de pub, rien n’est vendu, personne n’est suivi.</p>
        <h2>Qui nous aide</h2>
        <ul>
          <li>Supabase garde les données, sur des serveurs à Paris.</li>
          <li>Vercel sert le site.</li>
          <li>Resend envoie nos e-mails (confirmer ton e-mail, un nouveau mot de passe).</li>
          <li>Cloudflare fait la vérification « pas un robot » quand tu te connectes.</li>
          <li>
            Anthropic (Claude) lit le texte que tu lui demandes de lire (« Lis-le pour moi », un e-mail de réservation),
            seulement à ce moment-là. Ça ne sert pas à entraîner leur IA. On garde le nombre de lectures, jamais le
            texte.
          </li>
          <li>
            Photon (komoot) cherche les lieux : il reçoit ce que tu écris dans un champ de lieu ou de nom, au fur et à
            mesure, et la zone de ton voyage. Google Maps aussi, quand tu le demandes ou quand Photon ne trouve rien
            pour un « Où » ; il le reçoit par notre serveur, jamais ton nom ni ton e-mail.
          </li>
          <li>OpenFreeMap dessine les cartes. S’il ne peut pas, c’est OpenStreetMap.</li>
          <li>ExchangeRate-API donne les taux du jour. Il ne reçoit que la monnaie.</li>
          <li>
            Have I Been Pwned vérifie qu’un nouveau mot de passe n’a pas fuité : il reçoit un petit bout de sa forme
            brouillée, jamais le mot de passe.
          </li>
          {statsReady() && (
            <li>
              PostHog, sur des serveurs en Europe, compte des visites anonymes : le genre de page ouverte et quelques
              étapes (un compte ou un voyage créé, un lieu ou une option ajoutés ou choisis, quelque chose de payé, une
              invitation, un lien partagé, un avis). Jamais ton nom, ton e-mail, tes voyages ni ce que tu écris. Pas de
              cookie : un nombre au hasard pour la visite, oublié quand tu fermes ou recharges la page. Les chiffres
              sont gardés environ un an.
            </li>
          )}
          <li>
            Ton téléphone contacte directement Photon, les cartes, les taux
            {statsReady() ? ', la vérification du mot de passe et PostHog' : ' et la vérification du mot de passe'} :
            ils voient donc son adresse internet (IP), comme tout site.
          </li>
        </ul>
        <h2>Tes choix</h2>
        <ul>
          <li>Supprime ton compte quand tu veux, dans Ton compte : tes voyages partent avec.</li>
          <li>
            Une question, ou envie d’une copie de tes données ? Écris à <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
          </li>
        </ul>
        {statsReady() && <StatsChoice />}
        <h2>Qui voit quoi</h2>
        <p>
          Tes voyages sont vus seulement par les voyageurs que tu invites. Les admins de Voyage Fare peuvent voir ton
          prénom, ton e-mail, ta date d’arrivée et ton nombre de voyages, pour faire marcher le service et te répondre,
          jamais ce qu’il y a dans tes voyages. Les avis que tu envoies arrivent aux admins, avec la page où tu étais,
          ton téléphone et ton navigateur.
        </p>
        <h2>Qui est derrière</h2>
        <p>Voyage Fare est créé par Djamina, à son compte, à Saint-Martin.</p>
      </SketchBox>
    </>
  )
}
