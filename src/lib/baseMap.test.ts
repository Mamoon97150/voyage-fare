import { describe, expect, it } from 'vitest'
import { MAP_COLOURS, notebookStyle } from './baseMap'

// OpenFreeMap's style, recoloured with the notebook's palette (16 Nov).
const base = {
  version: 8,
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
    { id: 'water', type: 'fill', paint: { 'fill-color': '#aad' } },
    { id: 'park', type: 'fill', paint: { 'fill-color': '#cec' } },
    { id: 'highway_major_casing', type: 'line', paint: { 'line-color': '#999' } },
    { id: 'boundary_2', type: 'line', paint: { 'line-color': '#999' } },
    { id: 'label_city', type: 'symbol', paint: { 'text-color': '#000' } },
    { id: 'highway-shield-non-us', type: 'symbol', paint: {} },
  ],
}

describe('the map in the notebook colours', () => {
  it('paper, water, green, casings, borders and labels take the palette; shields are hidden', () => {
    for (const look of ['light', 'dark'] as const) {
      const c = MAP_COLOURS[look]
      const s = notebookStyle(base, look)
      const paint = (id: string) => s.layers.find((l) => l.id === id)!.paint!
      expect(paint('background')['background-color']).toBe(c.paper)
      expect(paint('water')['fill-color']).toBe(c.water)
      expect(paint('park')['fill-color']).toBe(c.green)
      expect(paint('highway_major_casing')['line-color']).toBe(c.casing)
      expect(paint('boundary_2')['line-color']).toBe(c.border)
      expect(paint('label_city')['text-color']).toBe(c.city)
      expect(paint('label_city')['text-halo-color']).toBe(c.halo)
      expect(s.layers.find((l) => l.id === 'highway-shield-non-us')!.layout).toEqual({ visibility: 'none' })
    }
  })

  it('leaves the original style untouched', () => {
    notebookStyle(base, 'dark')
    expect(base.layers[0].paint['background-color']).toBe('#fff')
  })

  it('a town named beside its pin isn’t written a second time by the map; the others are', () => {
    const named = notebookStyle(
      { ...base, layers: [...base.layers, { id: 'label_country_1', type: 'symbol', filter: ['has', 'x'] }] },
      'light',
      [[4.6, -74.1]],
    )
    const filter = (id: string) => named.layers.find((l) => l.id === id)!.filter
    // GeoJSON order: longitude first.
    expect(filter('label_city')).toEqual([
      '>',
      ['distance', { type: 'MultiPoint', coordinates: [[-74.1, 4.6]] }],
      20000,
    ])
    expect(filter('label_country_1')).toEqual(['has', 'x'])
    expect(notebookStyle(base, 'light').layers.find((l) => l.id === 'label_city')!.filter).toBeUndefined()
  })
})
