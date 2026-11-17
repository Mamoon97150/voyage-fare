// A fuller address search (16–17 Nov 2026): Google Maps, when the free search (OpenStreetMap)
// finds nothing. The Google key stays here, never in the app (secret GOOGLE_PLACES_KEY).
// Called three ways:
//  · by the app, signed in: "available" (is there a key?), "suggest" (what Google knows near the
//    place, as the person types) and "pick" (the position of the one they picked) — one
//    autocomplete session, so the typing is free and only the pick counts;
//  · by the daily job (x-hook-token, type "refresh"): positions 25+ days old are fetched again from
//    their place ID (Google lets us keep a position 30 days, the place ID forever).
// Hard caps per day, for everyone and for each person, so it can never cost anything by surprise:
// Google gives 10 000 position look-ups a month for free.
import { createClient } from 'npm:@supabase/supabase-js@2'
import postgres from 'npm:postgres@3.4.5'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })
const KEY = Deno.env.get('GOOGLE_PLACES_KEY') ?? ''
const ALLOWED = ['https://voyagefare.app', 'https://www.voyagefare.app', 'https://voyage-fare.vercel.app', 'http://localhost:5173']

// Per day. Suggest: abandoned sessions are billed per request (free up to 10 000 a month).
const CAPS = {
  suggest: { mine: 150, everyone: 300 },
  pick: { mine: 60, everyone: 300 },
  refresh: { mine: 300, everyone: 300 },
}

function cors(origin: string | null) {
  return {
    'Access-Control-Allow-Origin': origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

class Capped extends Error {}

async function count(user: string, kind: keyof typeof CAPS) {
  const [row] = await sql<{ mine: number; everyone: number }[]>`select * from private.count_place_search(${user}, ${kind})`
  if (row.mine > CAPS[kind].mine || row.everyone > CAPS[kind].everyone) throw new Capped()
}

type Suggestion = { placeId: string; name: string; detail: string }

async function suggest(input: string, lat: number | null, lon: number | null, session: string): Promise<Suggestion[]> {
  const body: Record<string, unknown> = { input, sessionToken: session, languageCode: 'en' }
  if (lat !== null && lon !== null)
    body.locationBias = { circle: { center: { latitude: lat, longitude: lon }, radius: 50000 } }
  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  })
  if (!res.ok) throw new Error(`autocomplete ${res.status}`)
  const data = await res.json()
  return ((data.suggestions ?? []) as { placePrediction?: Record<string, any> }[])
    .map((s) => s.placePrediction)
    .filter((p): p is Record<string, any> => Boolean(p?.placeId))
    .slice(0, 5)
    .map((p) => ({
      placeId: p.placeId,
      name: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
      detail: p.structuredFormat?.secondaryText?.text ?? '',
    }))
}

/** Only the position ("location": Place Details Essentials). */
async function position(placeId: string, session?: string): Promise<{ latitude: number; longitude: number } | null> {
  const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`)
  if (session) url.searchParams.set('sessionToken', session)
  const res = await fetch(url, {
    headers: { 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': 'location' },
    signal: AbortSignal.timeout(6000),
  })
  if (!res.ok) return null
  const data = await res.json()
  const loc = data.location
  return typeof loc?.latitude === 'number' && typeof loc?.longitude === 'number'
    ? { latitude: loc.latitude, longitude: loc.longitude }
    : null
}

/** The daily job: fetch again positions 25+ days old (both lines and options). */
async function refresh() {
  const rows = await sql<{ tbl: string; id: string; google_place_id: string }[]>`
    select 'items' as tbl, id, google_place_id from public.items
      where google_place_id is not null and (located_at is null or located_at < now() - interval '25 days')
    union all
    select 'options', id, google_place_id from public.options
      where google_place_id is not null and (located_at is null or located_at < now() - interval '25 days')
    limit 300`
  let done = 0
  for (const r of rows) {
    try {
      await count('00000000-0000-0000-0000-000000000000', 'refresh')
    } catch {
      break
    }
    const at = await position(r.google_place_id)
    if (!at) continue
    if (r.tbl === 'items')
      await sql`update public.items set latitude = ${at.latitude}, longitude = ${at.longitude}, located_at = now() where id = ${r.id}`
    else
      await sql`update public.options set latitude = ${at.latitude}, longitude = ${at.longitude}, located_at = now() where id = ${r.id}`
    done++
  }
  return done
}

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get('Origin')), 'Content-Type': 'application/json' }
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'POST only' }), { status: 405, headers })
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })

  try {
    const input = await req.json().catch(() => ({}))

    // 1. The daily job.
    const token = req.headers.get('x-hook-token')
    if (token) {
      const [s] = await sql<{ hook_token: string }[]>`select hook_token from private.push_settings where id = 1`
      if (token !== s?.hook_token) return reply({ error: 'Not allowed' }, 403)
      if (input.type === 'refresh') return reply({ refreshed: KEY ? await refresh() : 0 })
      return reply({ error: 'Unknown event' }, 400)
    }

    // 2. The app, signed in.
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: me } = await supabase.auth.getUser()
    if (!me.user) return reply({ error: 'Sign in first.' }, 401)
    if (input.action === 'available') return reply({ available: Boolean(KEY) })
    if (!KEY) return reply({ error: 'Google Maps search isn’t set up yet.' }, 503)

    const session = typeof input.session === 'string' ? input.session.slice(0, 64) : ''
    if (input.action === 'suggest') {
      const text = String(input.input ?? '').trim().slice(0, 120)
      if (text.length < 2) return reply({ suggestions: [] })
      await count(me.user.id, 'suggest')
      const lat = typeof input.lat === 'number' ? input.lat : null
      const lon = typeof input.lon === 'number' ? input.lon : null
      return reply({ suggestions: await suggest(text, lat, lon, session) })
    }
    if (input.action === 'pick') {
      const placeId = String(input.placeId ?? '')
      if (!/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) return reply({ error: 'Unknown place.' }, 400)
      await count(me.user.id, 'pick')
      const at = await position(placeId, session || undefined)
      return at ? reply({ placeId, ...at }) : reply({ error: 'Google Maps didn’t give its position.' }, 502)
    }
    return reply({ error: 'Unknown action' }, 400)
  } catch (e) {
    if (e instanceof Capped)
      return reply({ error: 'Google Maps search is resting for today: type the name, or paste a Google Maps link.' }, 429)
    console.error(e)
    return reply({ error: 'Something went wrong.' }, 500)
  }
})
