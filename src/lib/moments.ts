// Days (mockup days-v7): a day's moments in the order of the day, and what's in each.
import { tr } from './i18n'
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

/** A meal keeps the name the database gave it ("Lunch"): said in the language of the app. */
export const momentName = (m: Pick<Moment, 'name' | 'meal'>) =>
  m.meal && m.name.toLowerCase() === m.meal ? tr(m.name) : m.name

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

export type DaySection =
  | { key: string; hour: number; title: string; kind: 'moment'; at: DayMoment }
  | { key: string; hour: number; title: string; kind: 'lines'; items: Item[] }

const MEAL_NAMES: Record<string, string> = {
  breakfast: tr('Breakfast'),
  lunch: tr('Lunch'),
  dinner: tr('Dinner'),
}

/**
 * A day cut in sections, in its order: the moments, a meal written before there were moments under
 * its own name, then "Anytime" for what's on the day with no moment (28 Nov).
 */
export function daySections(
  detail: Pick<TripDetail, 'moments' | 'items'>,
  placeId: string,
  day: number,
  lines: Item[],
): DaySection[] {
  const sections: DaySection[] = momentsOn(detail, placeId, day).map((at) => ({
    key: at.moment.id,
    hour: hourOf(at.moment),
    title: momentName(at.moment),
    kind: 'moment',
    at,
  }))
  const inMoment = new Set((detail.moments ?? []).map((m) => m.id))
  const loose = lines.filter((i) => !i.moment_id || !inMoment.has(i.moment_id))
  for (const meal of ['breakfast', 'lunch', 'dinner']) {
    const items = loose.filter((i) => i.meal === meal)
    if (items.length)
      sections.push({ key: `meal-${meal}`, hour: MEAL_HOURS[meal], title: MEAL_NAMES[meal], kind: 'lines', items })
  }
  const rest = loose.filter((i) => !i.meal)
  if (rest.length) sections.push({ key: 'anytime', hour: 99, title: tr('Anytime'), kind: 'lines', items: rest })
  return sections.sort((a, b) => a.hour - b.hour)
}
