// Days (mockup days-v7, 28 Nov): moments to fill and meals, and what's picked in them.
import { supabase } from '../supabase'
import type { Meal } from './items'
import { sqlNull } from './sql'

/** A moment to fill ("Morning in Cartagena"), or a meal (asked twice, it's the same one). */
export async function addMoment(moment: { placeId: string; day: number; name?: string; meal?: Meal }): Promise<string> {
  const { data, error } = await supabase.rpc('add_moment', {
    p_place_id: moment.placeId,
    p_day: moment.day,
    p_kind: moment.meal ? 'meal' : 'fill',
    p_name: moment.name,
    p_meal: moment.meal,
  })
  if (error) throw error
  return data
}

/** Something in a moment: an idea, or picked straight away. */
export async function addToMoment(entry: {
  momentId: string
  kind: 'activity' | 'restaurant'
  name: string
  amount: number | null
  pick: boolean
}): Promise<string> {
  const { data, error } = await supabase.rpc('add_to_moment', {
    p_moment_id: entry.momentId,
    p_name: entry.name,
    p_kind: entry.kind,
    p_amount: entry.amount ?? undefined,
    p_pick: entry.pick,
  })
  if (error) throw error
  return data
}

/** Pick it (a meal has one: the other goes back to being an idea), or not. */
export async function pickInMoment(itemId: string, picked: boolean): Promise<void> {
  const { error } = await supabase.rpc('pick_in_moment', { p_item_id: itemId, p_picked: picked })
  if (error) throw error
}

/** Move an idea to a moment; null: back to No day yet. */
export async function putInMoment(itemId: string, momentId: string | null, pick = false): Promise<void> {
  const { error } = await supabase.rpc('put_in_moment', {
    p_item_id: itemId,
    p_moment_id: sqlNull(momentId),
    p_pick: pick,
  })
  if (error) throw error
}

/** Rename it, or move it to another day: what's in it follows. */
export async function updateMoment(id: string, change: { name: string; day_number: number }): Promise<void> {
  const { error } = await supabase.from('moments').update(change).eq('id', id)
  if (error) throw error
}

/** What's picked stays on its day, the ideas go to No day yet. */
export async function deleteMoment(id: string): Promise<void> {
  const { error } = await supabase.from('moments').delete().eq('id', id)
  if (error) throw error
}

/** Where a line is, and nothing else of it. */
export async function setItemPlace(
  id: string,
  at: { name: string; latitude: number | null; longitude: number | null; googleId?: string | null },
): Promise<void> {
  const { error } = await supabase
    .from('items')
    .update({
      location_name: at.name,
      latitude: at.latitude,
      longitude: at.longitude,
      google_place_id: at.googleId ?? null,
    })
    .eq('id', id)
  if (error) throw error
}

/** Off its day: back to being an idea. Refused for what's booked, paid or in a package. */
export async function unpickItem(itemId: string): Promise<void> {
  const { error } = await supabase.rpc('unpick_item', { p_item_id: itemId })
  if (error) throw error
}
