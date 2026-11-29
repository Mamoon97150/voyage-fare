import { afterEach, describe, expect, it, vi } from 'vitest'
import { countOf, langFor, setTexts, tr } from '../lib/i18n'
import { fr } from './fr'

afterEach(() => setTexts('en'))

const slots = (s: string) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort()

describe('the French texts', () => {
  it('every one keeps its values: {0}, {1}…', () => {
    const wrong = Object.entries(fr).filter(([en, said]) => slots(en).join() !== slots(said).join())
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
  it('« tu »: nobody is vouvoyé', () => {
    expect(Object.values(fr).filter((s) => /\b(vous|votre|vos)\b/i.test(s))).toEqual([])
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
    vi.doMock('./fr', () => {
      throw new Error('offline')
    })
    localStorage.setItem('vf-lang', 'fr')
    const i18n = await import('../lib/i18n')
    await i18n.startLanguage()
    expect(i18n.currentLang()).toBe('en')
    localStorage.clear()
    vi.doUnmock('./fr')
  })
})
