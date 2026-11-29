// Google Maps as the second search (16–17 Nov 2026), through our server function "place-search":
// the key never reaches the app. One session per search: typing is free, the pick counts.
import { tr, trServer } from './i18n'
import type { PlaceSuggestion } from './places'
import { supabase } from './supabase'

let available: Promise<boolean> | null = null
/** Is Google Maps search set up (the key exists)? Asked once. */
export function googleAvailable(): Promise<boolean> {
  // Anything wrong (offline, not set up): no Google, just the free search.
  available ??= Promise.resolve()
    .then(() => supabase.functions.invoke('place-search', { body: { action: 'available' } }))
    .then(({ data, error }) => !error && Boolean((data as { available?: boolean } | null)?.available))
    .catch(() => false)
  return available
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('place-search', { body })
  if (error) {
    const context = (error as { context?: Response }).context
    const said = context ? await context.json().catch(() => null) : null
    throw new Error(said?.error ? trServer(said.error) : tr('Google Maps search didn’t answer.'))
  }
  return data as T
}

/** A new session for one search (the field's focus → the pick). */
export const newSession = () => crypto.randomUUID()

export async function googleSuggest(
  input: string,
  near: { latitude: number; longitude: number } | null,
  session: string,
): Promise<PlaceSuggestion[]> {
  const { suggestions } = await call<{ suggestions: { placeId: string; name: string; detail: string }[] }>({
    action: 'suggest',
    input,
    lat: near?.latitude ?? null,
    lon: near?.longitude ?? null,
    session,
  })
  return suggestions.map((s) => ({
    name: s.name,
    detail: s.detail,
    country: null,
    latitude: NaN,
    longitude: NaN,
    googleId: s.placeId,
  }))
}

export function googlePick(placeId: string, session: string) {
  return call<{ placeId: string; latitude: number; longitude: number }>({ action: 'pick', placeId, session })
}
