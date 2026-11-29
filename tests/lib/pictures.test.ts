// @vitest-environment node
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PICTURES, pictureOf, tripPicture } from '../../src/lib/pictures'

const at = (name: string, country: string | null = null, nights = 1) => ({ name, country, nights })

describe('the picture of a trip', () => {
  it('from the country, in English or in French', () => {
    expect(pictureOf([at('Guatapé', 'Colombia')])).toBe('colonial')
    expect(pictureOf([at('Hanoï', 'Vietnam')])).toBe('junks')
    expect(pictureOf([at('Abidjan', 'Côte d’Ivoire')])).toBe('dakar')
    expect(pictureOf([at('Oslo', 'Norvège')])).toBe('fjord')
    expect(pictureOf([at('Marigot', 'Saint-Martin')])).toBe('creole')
  })
  it('a city with its own picture comes before its country', () => {
    expect(pictureOf([at('New York', 'United States')])).toBe('city')
    expect(pictureOf([at('Los Angeles', 'United States')])).toBe('pacific')
    expect(pictureOf([at('Bali', 'Indonesia')])).toBe('bali')
    expect(pictureOf([at('Venise', 'Italie')])).toBe('venice')
    expect(pictureOf([at('Tokyo', 'Japan', 4), at('Kyoto', 'Japan', 5)])).toBe('japan')
  })
  it('several countries: where the most nights are spent, the first when it’s a tie', () => {
    expect(pictureOf([at('Panama City', 'Panama', 1), at('Hoi An', 'Vietnam', 6)])).toBe('junks')
    expect(pictureOf([at('Lisbon', 'Portugal', 2), at('Sevilla', 'Spain', 2)])).toBe('tram')
  })
  it('nothing known: no picture (the suitcase stays)', () => {
    expect(pictureOf([])).toBeNull()
    expect(pictureOf([at('Somewhere'), at('Atlantis', 'Nowhere')])).toBeNull()
  })
  it('the one picked wins; one the app doesn’t have any more doesn’t', () => {
    const places = [at('Bogotá', 'Colombia')]
    expect(tripPicture({ picture: 'celebration' }, places)).toBe('celebration')
    expect(tripPicture({ picture: 'gone' }, places)).toBe('colonial')
    expect(tripPicture({ picture: null }, places)).toBe('colonial')
    expect(tripPicture({}, places)).toBe('colonial')
  })
  it('forty, each with its four files; no country or city in two of them', () => {
    expect(PICTURES).toHaveLength(40)
    for (const p of PICTURES)
      for (const f of ['day', 'night', 'day-s', 'night-s'])
        expect(existsSync(`public/illustrations/trips/${p.name}-${f}.webp`), `${p.name}-${f}`).toBe(true)
    for (const list of [PICTURES.map((p) => p.countries), PICTURES.map((p) => p.cities)]) {
      const words = list.flatMap((l) => l.split(' ').filter(Boolean))
      expect(words.filter((w, i) => words.indexOf(w) !== i)).toEqual([])
    }
  })
})
