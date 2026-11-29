// Days (mockup days-v7): a day's moments in the order of the day, and what's in each.
import type { Item, Moment, TripDetail } from './trips'

// Meals have their hour; a moment's is read in its name (English, French, Spanish), else midday.
const HOURS: [RegExp, number][] = [
  [/breakfast|petit.?d[ée]j|desayuno/i, 8],
  [/morning|matin|ma[ñn]ana/i, 10],
  [/lunch|d[ée]jeuner|almuerzo/i, 12],
  [/afternoon|apr[èe]s.?midi|tarde/i, 15],
  [/evening|sunset|soir|d[îi]ner|dinner|cena/i, 19],
  [/night|nuit|noche/i, 22],
]
const MEAL_HOURS: Record<string, number> = { breakfast: 8, lunch: 12.5, dinner: 19.5 }
const hourOf = (m: Moment) =>
  (m.meal ? MEAL_HOURS[m.meal] : undefined) ?? HOURS.find(([words]) => words.test(m.name))?.[1] ?? 13

export type DayMoment = { moment: Moment; picked: Item[]; ideas: Item[] }

export function momentsOn(detail: Pick<TripDetail, 'moments' | 'items'>, placeId: string, day: number): DayMoment[] {
  return (detail.moments ?? [])
    .filter((m) => m.place_id === placeId && m.day_number === day)
    .sort((a, b) => hourOf(a) - hourOf(b) || a.position - b.position)
    .map((moment) => {
      const all = detail.items.filter((i) => i.moment_id === moment.id)
      return {
        moment,
        picked: all.filter((i) => i.day_number !== null),
        ideas: all.filter((i) => i.day_number === null && i.status !== 'dropped'),
      }
    })
}

export const momentDays = (detail: Pick<TripDetail, 'moments'>, placeId: string) =>
  (detail.moments ?? []).filter((m) => m.place_id === placeId).map((m) => m.day_number)
