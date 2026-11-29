// The map under every map in the app (route, day, stays): OpenFreeMap (decided 16 Nov) — free, no
// account, no key, no limit, commercial use allowed — instead of OpenStreetMap's own tile servers,
// which ask apps not to lean on them. Its maps are drawn by the browser (MapLibre), so they're
// coloured in the notebook's own palette, by day and at night, instead of a filter over a picture.
import L from 'leaflet'

const STYLE = 'https://tiles.openfreemap.org/styles/positron'

type Look = 'light' | 'dark'

/** The notebook's map colours (tokens.css stays the reference for the app itself). */
export const MAP_COLOURS: Record<Look, Record<string, string>> = {
  light: {
    paper: '#f2ebdc',
    water: '#d5ddd6',
    green: '#e3e2cb',
    town: '#ece3d1',
    building: '#e4dac6',
    road: '#fbf7ee',
    casing: '#dccfb8',
    rail: '#c9bba3',
    border: '#b3a48c',
    label: '#776a5d',
    city: '#2c2620',
    halo: '#f6f0e3',
  },
  dark: {
    paper: '#221d18',
    water: '#192022',
    green: '#252a1f',
    town: '#28221c',
    building: '#2e2720',
    road: '#3b332a',
    casing: '#2a241e',
    rail: '#4a4035',
    border: '#6f6352',
    label: '#a99a86',
    city: '#ecdfc8',
    halo: '#1c1814',
  },
}

/** Metres around a pin: nearer, a name on the map is the same town's (or one of its suburbs). */
const SAME_TOWN = 20000

type Layer = {
  id: string
  type: string
  filter?: unknown
  paint?: Record<string, unknown>
  layout?: Record<string, unknown>
}
type Style = { layers: Layer[] } & Record<string, unknown>

/** Recolour OpenFreeMap's quiet "positron" style with the notebook's colours. */
export function notebookStyle(base: Style, look: Look, named: [lat: number, lng: number][] = []): Style {
  const c = MAP_COLOURS[look]
  const layers = base.layers.map((layer) => {
    const id = layer.id
    const paint = { ...(layer.paint ?? {}) }
    if (layer.type === 'background') paint['background-color'] = c.paper
    else if (layer.type === 'fill') {
      paint['fill-color'] = /water/.test(id)
        ? c.water
        : /park|wood|grass|glacier|ice/.test(id)
          ? c.green
          : /building/.test(id)
            ? c.building
            : /aeroway|road|pier/.test(id)
              ? c.road
              : c.town
      delete paint['fill-outline-color']
    } else if (layer.type === 'line') {
      paint['line-color'] = /waterway/.test(id)
        ? c.water
        : /boundary/.test(id)
          ? c.border
          : /rail/.test(id)
            ? c.rail
            : /casing/.test(id)
              ? c.casing
              : c.road
    } else if (layer.type === 'symbol') {
      paint['text-color'] = /city|country|state/.test(id) ? c.city : /water/.test(id) ? c.label : c.label
      paint['text-halo-color'] = c.halo
      paint['text-halo-width'] = 1.2
      // Road shields are images in another palette: leave them out.
      if (/shield/.test(id)) return { ...layer, paint, layout: { ...(layer.layout ?? {}), visibility: 'none' } }
    }
    // Towns we write ourselves beside their pin: the map doesn't write them a second time.
    if (named.length > 0 && /^label_(city|town|village|other)/.test(id)) {
      const pins = { type: 'MultiPoint', coordinates: named.map(([lat, lng]) => [lng, lat]) }
      const elsewhere = ['>', ['distance', pins], SAME_TOWN]
      return { ...layer, paint, filter: layer.filter ? ['all', layer.filter, elsewhere] : elsewhere }
    }
    return { ...layer, paint }
  })
  return { ...base, layers }
}

let baseStyle: Promise<Style> | null = null
function loadStyle(): Promise<Style> {
  baseStyle ??= fetch(STYLE).then((r) => {
    if (!r.ok) throw new Error(`map style ${r.status}`)
    return r.json() as Promise<Style>
  })
  return baseStyle
}

const currentLook = (): Look => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

/**
 * Put the notebook map under a Leaflet map. MapLibre is loaded only when a map is on screen.
 * No WebGL (rare: very old phones, tests): the map stays plain paper, the pins and lines still show.
 * Returns a function that removes it.
 */
export async function addBaseMap(
  map: L.Map,
  maxZoom: number,
  named: [lat: number, lng: number][] = [],
): Promise<() => void> {
  if (!hasWebGL()) return rasterFallback(map, maxZoom)
  // The style carries its own credits (OpenFreeMap © OpenMapTiles, data from OpenStreetMap).
  try {
    const [bridge, style, maplibre, worker] = await Promise.all([
      import('@maplibre/maplibre-gl-leaflet'),
      loadStyle(),
      import('maplibre-gl'),
      // MapLibre draws in a background worker; built by Vite as its own file (it can't find it alone).
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
    ])
    maplibre.setWorkerUrl(worker.default)
    await import('maplibre-gl/dist/maplibre-gl.css')
    const layer = bridge.maplibreGL({
      style: notebookStyle(style, currentLook(), named) as never,
      maxZoom,
      interactive: false,
    } as never)
    layer.addTo(map)
    // Day ↔ night: recolour without reloading the map.
    const recolour = () => layer.getMaplibreMap().setStyle(notebookStyle(style, currentLook(), named) as never)
    window.addEventListener('vf-theme', recolour)
    return () => {
      window.removeEventListener('vf-theme', recolour)
      layer.remove()
    }
  } catch {
    return rasterFallback(map, maxZoom)
  }
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/** No WebGL (very old phone, some locked-down browsers): the plain picture map, toned by CSS. */
async function rasterFallback(map: L.Map, maxZoom: number): Promise<() => void> {
  try {
    const layer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom,
      className: 'base-raster',
    }).addTo(map)
    return () => layer.remove()
  } catch {
    return () => undefined
  }
}
