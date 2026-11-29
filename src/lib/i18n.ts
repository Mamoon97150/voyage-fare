// The app in English or French (29 Nov). The English text is its own key: tr('Where we sleep'). In
// French it's looked up in src/lang/fr.ts; one that's missing shows in English, never blank.
// The language is read once, before the app starts (main.tsx); changing it reloads the page.
export type LangChoice = 'auto' | 'en' | 'fr'
export type Lang = 'en' | 'fr'

/** Until every text has its French, nobody gets it by itself: only who picks it (Me, in dev). */
export const FRENCH_READY = false

const KEY = 'vf-lang'
let lang: Lang = 'en'
let texts: Record<string, string> = {}
let server: [RegExp, string][] = []

export function langChoice(): LangChoice {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'en' || v === 'fr' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

/** Auto: the phone's own language. */
export function langFor(choice: LangChoice, phone: string | undefined, ready = FRENCH_READY): Lang {
  if (choice !== 'auto') return choice
  return ready && phone?.toLowerCase().startsWith('fr') ? 'fr' : 'en'
}

export function setLangChoice(choice: LangChoice) {
  try {
    if (choice === 'auto') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, choice)
  } catch {
    // Private browsing: it can't be kept.
  }
  window.location.reload()
}

const has = (text: string) => Object.hasOwn(texts, text)

/** Use these texts from now on (the start of the app, and the tests). */
export function setTexts(next: Lang, french: Record<string, string> = {}, frenchServer: Record<string, string> = {}) {
  lang = next
  texts = next === 'fr' ? french : {}
  const exact = (part: string) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  server = Object.entries(next === 'fr' ? frenchServer : {}).map(([en, said]) => [
    new RegExp(`^${en.split('%').map(exact).join('(.+)')}$`),
    said,
  ])
}

/** Before anything is drawn. French that can't be fetched (offline, first time): English. */
export async function startLanguage() {
  const wanted = langFor(langChoice(), navigator.language)
  if (wanted === 'fr') {
    try {
      const { fr, frServer } = await import('../lang/fr')
      setTexts('fr', fr, frServer)
    } catch {
      setTexts('en')
    }
  }
  document.documentElement.lang = lang
}

/** A text people read, with its values: tr('Day {0}', 3). */
export function tr(text: string, ...values: unknown[]): string {
  // A counted word said alone ("a day each"): its singular.
  const said = (has(text) ? texts[text] : text).split('|')[0]
  return values.length ? said.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? '')) : said
}

/** The same English said two ways in French: trIn('payment', 'Deposit') is « Acompte », not « Caution ». */
export const trIn = (where: string, text: string, ...values: unknown[]) =>
  tr(has(`${text}§${where}`) ? `${text}§${where}` : text, ...values)

/** "1 night", "4 nights"; French has its own pair ("nuit|nuits"), and says 0 and 1.5 in the singular. */
export function countOf(n: number, one: string, many: string): string {
  const pair = has(one) ? texts[one].split('|') : undefined
  if (lang === 'fr' && pair) return `${n} ${Math.abs(n) < 2 ? pair[0] : (pair[1] ?? pair[0])}`
  return `${n} ${n === 1 ? one : many}`
}

/** What the database or a server function answered ("Fort is booked: …"), in the app's language. */
export function trServer(message: string): string {
  for (const [rule, said] of server) {
    const found = rule.exec(message)
    if (found) {
      let i = 0
      return said.replace(/%/g, () => found[++i] ?? '')
    }
  }
  return message
}

/** For dates. */
export const locale = () => (lang === 'fr' ? 'fr-FR' : 'en-GB')
export const currentLang = () => lang
