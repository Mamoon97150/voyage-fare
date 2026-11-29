import { tr } from './i18n'

// The trips' pictures (fusain and pastel, 29 Nov; board design/mockups/fusain-all-v7.html): forty, day
// and night, in public/illustrations/trips. The app picks one from the places; Trip settings change it.
// Words are compared without accents, in lower case, with dashes: countries and cities in English and
// in French, as the place search or an AI may write them.
type Picture = { name: string; label: string; countries: string; cities: string }

// prettier-ignore
export const PICTURES: Picture[] = [
  { name: 'colonial', label: tr('Colonial town'), countries: 'colombia panama ecuador nicaragua guatemala venezuela bolivia', cities: 'cartagena' },
  { name: 'japan', label: tr('Japan'), countries: 'japan japon', cities: 'kyoto' },
  { name: 'bay', label: tr('Caribbean bay'), countries: 'guadeloupe barbados antigua grenada dominica saint-lucia sainte-lucie bahamas jamaica jamaique anguilla', cities: '' },
  { name: 'creole', label: tr('Creole town'), countries: 'saint-martin sint-maarten martinique cuba curacao aruba haiti puerto-rico dominican-republic republique-dominicaine guyane french-guiana', cities: 'havana la-havane willemstad fort-de-france marigot philipsburg' },
  { name: 'lake', label: tr('Lakes and mountains'), countries: 'switzerland suisse new-zealand nouvelle-zelande canada slovenia slovenie liechtenstein', cities: 'annecy chamonix patagonia' },
  { name: 'tram', label: tr('Southern city'), countries: 'portugal', cities: 'lisbon lisbonne porto san-francisco naples' },
  { name: 'city', label: tr('Big city'), countries: 'united-states etats-unis united-states-of-america', cities: 'new-york chicago boston philadelphia toronto montreal brooklyn' },
  { name: 'greece', label: tr('Greek islands'), countries: 'greece grece cyprus chypre malta malte', cities: 'santorini mykonos' },
  { name: 'paris', label: tr('Paris'), countries: 'france', cities: 'paris' },
  { name: 'venice', label: tr('Venice'), countries: '', cities: 'venice venise venezia burano' },
  { name: 'hills', label: tr('Vineyards and hills'), countries: 'italy italie san-marino', cities: 'tuscany florence bordeaux avignon aix-en-provence' },
  { name: 'medina', label: tr('Medina'), countries: 'morocco maroc tunisia tunisie algeria algerie', cities: 'marrakesh marrakech fez fes' },
  { name: 'savanna', label: tr('Savanna'), countries: 'kenya tanzania tanzanie south-africa afrique-du-sud botswana namibia namibie zimbabwe zambia uganda rwanda madagascar', cities: '' },
  { name: 'jungle', label: tr('Rainforest'), countries: 'costa-rica belize honduras suriname guyana reunion mauritius maurice gabon cameroon cameroun', cities: '' },
  { name: 'bali', label: tr('Rice terraces'), countries: 'indonesia indonesie sri-lanka', cities: 'bali ubud' },
  { name: 'thailand', label: tr('Golden temples'), countries: 'thailand thailande cambodia cambodge laos myanmar', cities: 'bangkok' },
  { name: 'india', label: tr('Palaces'), countries: 'india inde nepal pakistan bangladesh', cities: 'jaipur udaipur' },
  { name: 'fjord', label: tr('Fjords'), countries: 'norway norvege sweden suede finland finlande denmark danemark iceland islande faroe-islands', cities: '' },
  { name: 'snow', label: tr('Snowy village'), countries: 'austria autriche andorra andorre', cities: 'courchevel zermatt meribel' },
  { name: 'andes', label: tr('The Andes'), countries: 'peru perou chile chili argentina argentine', cities: 'cusco machu-picchu' },
  { name: 'road', label: tr('Road trip'), countries: 'jordan jordanie oman united-arab-emirates emirats-arabes-unis saudi-arabia arabie-saoudite', cities: 'las-vegas phoenix grand-canyon dubai moab' },
  { name: 'harbour', label: tr('Old harbour'), countries: 'croatia croatie montenegro albania albanie estonia lettonie latvia', cities: 'marseille la-rochelle saint-malo nice honfleur dubrovnik' },
  { name: 'mexico', label: tr('Mexico'), countries: 'mexico mexique el-salvador', cities: '' },
  { name: 'lagoon', label: tr('Lagoon'), countries: 'french-polynesia polynesie-francaise maldives seychelles fiji fidji new-caledonia nouvelle-caledonie', cities: 'bora-bora tahiti zanzibar' },
  { name: 'london', label: tr('British street'), countries: 'united-kingdom royaume-uni england', cities: 'london londres' },
  { name: 'spain', label: tr('Spanish patio'), countries: 'spain espagne', cities: 'seville sevilla granada barcelona barcelone' },
  { name: 'danube', label: tr('Old Europe'), countries: 'germany allemagne czechia czech-republic tchequie hungary hongrie poland pologne slovakia slovaquie romania roumanie serbia serbie bulgaria bulgarie ukraine lithuania lituanie', cities: 'prague budapest vienna vienne salzburg' },
  { name: 'amsterdam', label: tr('Canal houses'), countries: 'netherlands pays-bas belgium belgique luxembourg', cities: 'amsterdam bruges' },
  { name: 'ireland', label: tr('Green cliffs'), countries: 'ireland irlande', cities: 'edinburgh edimbourg inverness galway brest' },
  { name: 'istanbul', label: tr('Domes on the water'), countries: 'turkey turkiye turquie lebanon liban israel georgia armenia iran', cities: '' },
  { name: 'egypt', label: tr('The Nile'), countries: 'egypt egypte sudan soudan', cities: '' },
  { name: 'metropolis', label: tr('Night city'), countries: 'china chine south-korea coree-du-sud taiwan singapore singapour hong-kong malaysia malaisie', cities: 'tokyo osaka hong-kong seoul shanghai kuala-lumpur' },
  { name: 'junks', label: tr('Limestone bay'), countries: 'vietnam viet-nam philippines', cities: 'ha-long phuket krabi' },
  { name: 'rio', label: tr('Rio'), countries: 'brazil bresil uruguay paraguay', cities: '' },
  { name: 'pacific', label: tr('Ocean road'), countries: 'australia australie', cities: 'los-angeles san-diego santa-monica malibu miami honolulu hawaii' },
  { name: 'dakar', label: tr('Painted boats'), countries: 'senegal ivory-coast cote-divoire ghana togo benin nigeria gambia gambie cape-verde cap-vert guinea guinee', cities: '' },
  { name: 'cruise', label: tr('Cruise'), countries: '', cities: '' },
  { name: 'camping', label: tr('Camping'), countries: '', cities: '' },
  { name: 'celebration', label: tr('Celebration'), countries: '', cities: '' },
  { name: 'festival', label: tr('Festival'), countries: '', cities: '' },
]

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .trim()
    .replace(/[^a-z]+/g, '-')

const index = (pick: (p: Picture) => string) =>
  new Map(
    PICTURES.flatMap((p) =>
      pick(p)
        .split(' ')
        .filter(Boolean)
        .map((w) => [w, p.name] as const),
    ),
  )
const CITIES = index((p) => p.cities)
const COUNTRIES = index((p) => p.countries)

type Place = { name: string; nights: number | null; country?: string | null }

/** The picture the places ask for: where the most nights are spent, else the first. */
export function pictureOf(places: Place[]): string | null {
  const nights = new Map<string, number>()
  for (const p of places) {
    const found =
      CITIES.get(plain(p.name)) ?? COUNTRIES.get(plain(p.country ?? '')) ?? COUNTRIES.get(plain(p.name)) ?? null
    if (found) nights.set(found, (nights.get(found) ?? 0) + Math.max(1, p.nights ?? 1))
  }
  let best: string | null = null
  for (const [name, n] of nights) if (best === null || n > (nights.get(best) ?? 0)) best = name
  return best
}

/** The picture shown: the one picked, when the app still has it, else the one the places ask for. */
export function tripPicture(trip: { picture?: string | null }, places: Place[]): string | null {
  return PICTURES.some((p) => p.name === trip.picture) ? (trip.picture as string) : pictureOf(places)
}
