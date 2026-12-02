import { afterEach, describe, expect, it, vi } from 'vitest'
import { countOf, langFor, setTexts, tr, trIn, trServer } from '../../src/lib/i18n'
import { readdirSync, readFileSync } from 'node:fs'
// @ts-expect-error a plain script, no types
import { keysOf } from '../../scripts/i18n-keys.mjs'
import { fr, frServer } from '../../src/lang/fr'

afterEach(() => setTexts('en'))

// A group is a « vous »: said in its own texts, its name sometimes left out.
const GROUP = ['{0} are owed', '{0} owe', '{0} are all square', '{0} paid {1} · your share of it is {2}']
// The welcome page speaks to the group that travels (approved 1 Dec).
const WELCOME = [
  'Plan it together, and know what it really costs each of you.',
  'All your ideas, on one page',
  'Day by day: where you sleep, what you want to see, the restaurant someone told you about.',
  'Three places to stay, side by side. Circle your coup de cœur, it goes in the budget.',
]
const group = (en: string) => en.includes('§') || GROUP.includes(en) || WELCOME.includes(en)

const slots = (s: string) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort()

describe('the French texts', () => {
  it('every one keeps its values: {0}, {1}…', () => {
    const wrong = Object.entries(fr).filter(([en, said]) => !group(en) && slots(en).join() !== slots(said).join())
    expect(wrong).toEqual([])
  })
  it('none is empty; straight apostrophes are typed as curly ones, like the English', () => {
    expect(Object.entries(fr).filter(([, said]) => !said.trim() || said.includes("'"))).toEqual([])
  })
  it('spaces at the ends stay: pieces are glued together', () => {
    // French puts a space before : ; ! ?
    const ends = (s: string) => [/^ (?![:;!?])/.test(s), s.endsWith(' ')].join()
    expect(Object.entries(fr).filter(([en, said]) => ends(en) !== ends(said))).toEqual([])
  })
  it('« tu »: nobody is vouvoyé (a group is a « vous », said in its own texts)', () => {
    const vous = /\b(vous(?! deux)|votre|vos|\p{L}+ez)\b/iu
    const wrong = Object.entries(fr).filter(
      ([en, s]) => !group(en) && vous.test(s.replace(/entre vous|assez|chez/g, '')),
    )
    expect(wrong).toEqual([])
  })
})

describe('saying a text', () => {
  it('English is its own text; a missing French shows in English, never blank', () => {
    expect(tr('Day {0}', 3)).toBe('Day 3')
    setTexts('fr', { 'Day {0}': 'Jour {0}' })
    expect(tr('Day {0}', 3)).toBe('Jour 3')
    expect(tr('Not translated')).toBe('Not translated')
    expect(tr('constructor')).toBe('constructor')
  })
  it('counts: French says 0 in the singular', () => {
    expect([0, 1, 2].map((n) => countOf(n, 'night', 'nights'))).toEqual(['0 nights', '1 night', '2 nights'])
    setTexts('fr', fr)
    expect([0, 1, 2].map((n) => countOf(n, 'night', 'nights'))).toEqual(['0 nuit', '1 nuit', '2 nuits'])
    expect(tr('day')).toBe('jour')
  })
})

describe('which language', () => {
  it('the one picked; else the phone’s, once French is ready', () => {
    expect(langFor('fr', 'en-US', false)).toBe('fr')
    expect(langFor('en', 'fr-FR', true)).toBe('en')
    expect(langFor('auto', 'fr-CA', true)).toBe('fr')
    expect(langFor('auto', 'es', true)).toBe('en')
    expect(langFor('auto', undefined, true)).toBe('en')
  })
  it('not ready: a French phone stays in English', () => {
    expect(langFor('auto', 'fr-FR', false)).toBe('en')
  })
  it('French that can’t be fetched: the app still opens, in English', async () => {
    vi.resetModules()
    vi.doMock('../../src/lang/fr', () => {
      throw new Error('offline')
    })
    localStorage.setItem('vf-lang', 'fr')
    const i18n = await import('../../src/lib/i18n')
    await i18n.startLanguage()
    expect(i18n.currentLang()).toBe('en')
    localStorage.clear()
    vi.doUnmock('../../src/lang/fr')
  })
})

describe('nothing left in English', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
      f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`],
    )
  it('every text of the app has its French', () => {
    const sources = files('src').filter((f) => /\.tsx?$/.test(f) && !/\.test\.|database\.types|\/lang\//.test(f))
    expect(sources.flatMap(keysOf).filter((k: string) => !Object.hasOwn(fr, k))).toEqual([])
  })
  it('so does everything the database refuses with', () => {
    const rules = files('supabase/migrations').flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/raise exception\s+'((?:[^']|'')*)'([^;]*);/g)]
        .filter((m) => m[2].includes('P0001') || !m[2].includes('errcode'))
        .map((m) => m[1].replaceAll("''", "'")),
    )
    expect(rules.length).toBeGreaterThan(50)
    expect(rules.filter((r) => !Object.hasOwn(frServer, r))).toEqual([])
  })
  it('a refusal keeps its names, in their order; an unknown one stays as it is', () => {
    const said = 'Fort (A+B) is booked: change it on the trip page first.'
    expect(trServer(said)).toBe(said)
    setTexts('fr', fr, frServer)
    expect(trServer(said)).toBe('Fort (A+B) est réservé : change ça d’abord sur la page du voyage.')
    expect(trServer('Ana is the only one on “Surf”: change that first.')).toBe(
      'Il n’y a que Ana sur « Surf » : change ça d’abord.',
    )
    expect(trServer('Something else')).toBe('Something else')
  })
  it('a deposit: caution for a car, acompte for a payment', () => {
    setTexts('fr', fr)
    expect([tr('Deposit'), trIn('payment', 'Deposit'), trIn('payment', 'Balance')]).toEqual([
      'Caution',
      'Acompte',
      'Solde',
    ])
  })
})

describe('French never drives the logic', () => {
  it('no comparison with a translated word', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
        f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`],
      )
    const bad = files('src')
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
      .filter((f) => /[!=]== tr\(|tr\([^()]*\) [!=]==/.test(readFileSync(f, 'utf8')))
    expect(bad).toEqual([])
  })
})

describe('the emails', () => {
  const dir = 'supabase/templates'
  it.each(['confirm-signup', 'reset-password', 'change-email'])(
    '%s: balanced, both languages, its link once',
    (name) => {
      const html = readFileSync(`${dir}/${name}.html`, 'utf8')
      const count = (rx: RegExp) => (html.match(rx) ?? []).length
      expect(count(/\{\{ if /g)).toBe(count(/\{\{ end \}\}/g))
      expect(count(/\{\{ if \$fr \}\}/g)).toBe(count(/\{\{ else \}\}/g))
      expect(count(/\{\{ \.ConfirmationURL \}\}/g)).toBe(1)
      expect(html).toMatch(/Ce n’est pas toi/)
      expect(html).toMatch(/The link works once/)
    },
  )
})
