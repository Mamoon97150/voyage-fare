// Budget and Who paid (build 4, mockups budget-v4 / who-paid-v4): what each card says, worked out
// from the trip and its money. The database does the sums (BR-13); this file only picks and words.
import { plural } from './tripText'
import { tr, trIn } from './i18n'
import { formatMoney, num } from './money'
import { shortDay } from './tripText'
import type { Item, TripDetail, TripMoney } from './trips'
import { itemLine, itemTitle, leftLine, type Mode } from './tripView'

export const CATEGORIES: { key: string; label: string }[] = [
  { key: 'main_transport', label: tr('Travel') },
  { key: 'accommodation', label: tr('Stay') },
  { key: 'local_transport', label: tr('Getting around') },
  { key: 'activities', label: tr('Activities') },
  { key: 'food', label: tr('Food') },
  { key: 'insurance', label: tr('Insurance') },
  { key: 'package', label: tr('Package') },
  { key: 'buffer', label: tr('Other') },
]

export type MoneyLine = {
  key: string
  name: string
  meta: string
  amount: number | null
  confirmed: number
  estimated: number
  word?: string
}

/** "67 € confirmed · 255 € estimated", "18 € estimated", "" */
function split(confirmed: number, estimated: number, currency: string): string {
  return [
    confirmed > 0 ? tr('{0} confirmed', formatMoney(Math.round(confirmed), currency)) : null,
    estimated > 0 ? tr('{0} estimated', formatMoney(Math.round(estimated), currency)) : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

const priced = (detail: TripDetail, item: Item) =>
  detail.options.find((o) => o.item_id === item.id && o.is_chosen && o.amount !== null) !== undefined
const unpriced = (detail: TripDetail, item: Item) =>
  item.status !== 'dropped' && detail.options.some((o) => o.item_id === item.id && o.is_chosen) && !priced(detail, item)
const counted = (item: Item) => item.status !== 'dropped' && item.status !== 'idea'

/** Everything that counts here is in a package: there's no amount to show, and "0 €" would mislead. */
function allInPackage(items: Item[]): boolean {
  const here = items.filter(counted)
  return here.length > 0 && here.every((i) => i.package_id)
}

/** A place with nothing to pay apart from a package (a free visit doesn't change that): no "0 €". */
export function onlyPackage(detail: TripDetail, placeId: string, amount: number | null): boolean {
  if (amount) return false
  const here = detail.items.filter((i) => i.place_id === placeId && counted(i))
  return here.some((i) => i.package_id) && here.every((i) => i.package_id || (amount === 0 && !unpriced(detail, i)))
}

/** Your share (or the whole trip) by category: biggest first; "Included" and "Free" at the end. */
export function categoryLines(detail: TripDetail, money: TripMoney, viewer: string | null, mode: Mode): MoneyLine[] {
  const rows =
    mode === 'mine' && viewer ? money.travellerCategories.filter((r) => r.traveller_id === viewer) : money.categories
  const currency = detail.trip.currency
  const lines = CATEGORIES.flatMap(({ key, label }) => {
    const row = rows.find((r) => r.category === key)
    const items = detail.items.filter((i) => i.category === key && counted(i))
    if (!row && items.length === 0) return []
    const confirmed = num(row?.confirmed) ?? 0
    const estimated = num(row?.estimated) ?? 0
    const amount = num(row?.current)
    const missing = items.filter((i) => unpriced(detail, i)).length
    const names =
      items.length <= 2 && key !== 'package' ? items.map((i) => itemTitle(detail, i).title).join(', ') : null
    const zero = amount === 0 || (amount === null && missing === 0)
    // Every line here is in a package (build 6): say so, not a misleading 0 €.
    const inPackage = allInPackage(items)
    const word =
      zero && items.length > 0
        ? inPackage
          ? tr('in the package')
          : items.every((i) => i.status === 'booked' || i.status === 'paid')
            ? tr('Included')
            : tr('Free')
        : undefined
    const meta = [
      key === 'package' ? packageCovers(detail) : names,
      split(confirmed, estimated, currency) || null,
      missing ? tr('{0} without a price', missing) : null,
    ]
      .filter(Boolean)
      .join(' · ')
    return [{ key, name: label, meta, amount, confirmed, estimated, word }]
  })
  return lines.sort((a, b) => Number(Boolean(a.word)) - Number(Boolean(b.word)) || (b.amount ?? 0) - (a.amount ?? 0))
}

/** What was paid in cash (build 10's leftover, 1 Dec): your share of it, or the whole trip's. */
export function cashTotal(detail: TripDetail, viewer: string | null, mode: Mode): number {
  const sum = detail.items
    .filter((i) => i.is_cash && i.status === 'paid')
    .reduce((total, i) => total + (itemLine(detail, i, viewer, mode).amount ?? 0), 0)
  return Math.round(sum * 100) / 100
}

/** Your share (or the whole trip) by place, and what isn't tied to a place (BR-9: no total here). */
export function placeLines(
  detail: TripDetail,
  viewer: string | null,
  mode: Mode,
): { lines: MoneyLine[]; untied: number; packages: number } {
  const currency = detail.trip.currency
  const mine = mode === 'mine' && viewer
  const lines = [...detail.places]
    .sort((a, b) => a.position - b.position)
    .map((p) => {
      const row = mine
        ? detail.travellerPlaceTotals.find((r) => r.place_id === p.id && r.traveller_id === viewer)
        : detail.placeTotals.find((r) => r.place_id === p.id)
      const confirmed = num(row?.confirmed) ?? 0
      const estimated = num(row?.estimated) ?? 0
      const nights = p.nights ? plural(p.nights, 'night') : null
      const covered = detail.items.filter((i) => i.place_id === p.id && i.package_id && i.status !== 'dropped')
      const amount = num(row?.current)
      const word = onlyPackage(detail, p.id, amount) ? tr('in the package') : undefined
      return {
        key: p.id,
        name: p.name,
        meta: [nights, split(confirmed, estimated, currency) || null, word ? null : inPackageWords(covered)]
          .filter(Boolean)
          .join(' · '),
        amount,
        confirmed,
        estimated,
        word,
      }
    })
  const total = mine
    ? num(detail.travellerShares.find((s) => s.traveller_id === viewer)?.share_current)
    : num(detail.budget?.current_total)
  const placed = lines.reduce((sum, l) => sum + (l.amount ?? 0), 0)
  // The packages' part of what isn't tied to a place (build 6): said apart, once for the whole trip.
  const packages = detail.items
    .filter((i) => i.kind === 'package' && counted(i))
    .reduce((sum, i) => sum + (itemLine(detail, i, viewer, mode).amount ?? 0), 0)
  const untied = Math.max(0, Math.round(((total ?? 0) - placed) * 100) / 100)
  return {
    lines,
    untied: Math.max(0, Math.round((untied - packages) * 100) / 100),
    packages: Math.round(packages * 100) / 100,
  }
}

/** Each traveller's share, with what's only theirs or not theirs (a gift, "just yours: the jet-ski"). */
export function everyoneLines(detail: TripDetail, viewer: string | null) {
  const n = detail.travellers.length
  return detail.travellers.map((t) => {
    const splitItems = detail.items.filter((i) => counted(i) && detail.shares.some((s) => s.item_id === i.id))
    const on = (i: Item) => detail.shares.some((s) => s.item_id === i.id && s.traveller_id === t.id)
    const sharedBy = (i: Item) => detail.shares.filter((s) => s.item_id === i.id).length
    // Not in: what several others share without them (a gift). A line for one person is "just theirs", not news for everyone else.
    const notIn = splitItems
      .filter((i) => !on(i) && sharedBy(i) > 1 && sharedBy(i) < n)
      .map((i) => itemTitle(detail, i).title)
    const only = splitItems.filter((i) => on(i) && sharedBy(i) === 1 && n > 1).map((i) => itemTitle(detail, i).title)
    const you = t.id === viewer
    const meta = [
      you ? tr('you') : null,
      only.length ? tr(you ? 'just yours: {0}' : 'just theirs: {0}', only.slice(0, 2).join(', ')) : null,
      notIn.length ? tr('not in: {0}', notIn.slice(0, 2).join(', ')) : null,
    ]
      .filter(Boolean)
      .join(' · ')
    return {
      id: t.id,
      name: t.name,
      meta,
      amount: num(detail.travellerShares.find((s) => s.traveller_id === t.id)?.share_current),
    }
  })
}

/** Chosen, but no price yet: not counted (BR-4). */
export function notCounted(detail: TripDetail): string[] {
  // In trip order: place by place, day by day.
  const where = (i: Item) => detail.places.find((p) => p.id === i.place_id)?.position ?? Number.MAX_SAFE_INTEGER
  return detail.items
    .filter((i) => unpriced(detail, i))
    .sort((a, b) => where(a) - where(b) || (a.day_number ?? 99) - (b.day_number ?? 99) || a.position - b.position)
    .map((i) => itemTitle(detail, i).title)
}

// ── Who paid ────────────────────────────────────────────────────────────────

const nameOf = (detail: TripDetail, id: string | null) =>
  detail.travellers.find((t) => t.id === id)?.name ?? tr('Someone')

// Who pays together (build 10): a group settles up as one. A "party" is a group, or someone on their own.

export type Party = { key: string; groupId: string | null; members: string[]; name: string }

/** "Djamina & Danielle", "Ana, Bea & Cleo". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}

/** The groups and the people on their own, in trip order. */
export function parties(detail: TripDetail): Party[] {
  const seen = new Set<string>()
  const list: Party[] = []
  for (const t of detail.travellers) {
    const g = t.pay_group_id ?? null
    if (g) {
      if (seen.has(g)) continue
      seen.add(g)
      const members = detail.travellers.filter((x) => x.pay_group_id === g)
      list.push({ key: g, groupId: g, members: members.map((m) => m.id), name: joinNames(members.map((m) => m.name)) })
    } else list.push({ key: t.id, groupId: null, members: [t.id], name: t.name })
  }
  return list
}

export const hasGroups = (detail: TripDetail) => detail.travellers.some((t) => t.pay_group_id)

function partyOf(detail: TripDetail, travellerId: string | null): Party | undefined {
  return parties(detail).find((p) => travellerId !== null && p.members.includes(travellerId))
}

/** How a party is called to the viewer: "you", "you two", "your group", or its name. */
function partyWords(party: Party | undefined, viewer: string | null): string {
  if (!party) return tr('Someone')
  if (viewer && party.members.includes(viewer)) {
    return party.members.length === 1 ? tr('you') : party.members.length === 2 ? tr('you two') : tr('your group')
  }
  return party.name
}

const capital = (w: string) => w.slice(0, 1).toUpperCase() + w.slice(1)

/** The one thing to know first: owed, owe, or square. With a group, it speaks for the group. */
export function headline(detail: TripDetail, money: TripMoney, viewer: string | null) {
  const mine = partyOf(detail, viewer)
  const grouped = Boolean(mine?.groupId)
  const row = grouped ? money.parties?.find((p) => p.group_id === mine?.groupId) : undefined
  const b = money.balances.find((x) => x.traveller_id === viewer)
  const balance = num(grouped ? row?.balance : b?.balance) ?? 0
  const paid = num(grouped ? row?.paid : b?.paid) ?? 0
  const share = num(grouped ? row?.share_of_paid : b?.share_of_paid) ?? 0
  const currency = detail.trip.currency
  const who = grouped ? (mine!.members.length === 2 ? tr('You two') : tr('Your group')) : tr('You')
  const words =
    Math.abs(balance) < 0.5
      ? grouped
        ? tr('{0} are all square', who)
        : tr('You’re all square')
      : balance > 0
        ? grouped
          ? tr('{0} are owed', who)
          : tr('You are owed')
        : grouped
          ? tr('{0} owe', who)
          : tr('You owe')
  return {
    words,
    amount: Math.abs(balance) < 0.5 ? null : Math.abs(balance),
    owed: balance > 0,
    sub: grouped
      ? tr(
          '{0} paid {1} · your share of it is {2}',
          who.toLowerCase(),
          formatMoney(Math.round(paid), currency),
          formatMoney(Math.round(share), currency),
        )
      : tr(
          'you paid {0} · your share of it is {1}',
          formatMoney(Math.round(paid), currency),
          formatMoney(Math.round(share), currency),
        ),
  }
}

/** "Danielle pays you", "You pay Bea", "Peggy & Gabriel pay you two". */
export function settleWords(
  detail: TripDetail,
  from: string,
  to: string,
  viewer: string | null,
  groups?: { from?: string | null; to?: string | null },
): string {
  const fromParty = groups?.from ? parties(detail).find((p) => p.groupId === groups.from) : partyOf(detail, from)
  const toParty = groups?.to ? parties(detail).find((p) => p.groupId === groups.to) : partyOf(detail, to)
  const f = partyWords(fromParty, viewer)
  const t = partyWords(toParty, viewer)
  const self = (p: Party | undefined) => viewer !== null && p?.members.length === 1 && p.members[0] === viewer
  const many = (fromParty?.members.length ?? 1) > 1
  const mine = (p: Party | undefined) => viewer !== null && Boolean(p?.members.includes(viewer))
  if (self(fromParty)) return tr('You pay {0}', t)
  if (self(toParty)) return many ? tr('{0} pay you', capital(f)) : tr('{0} pays you', capital(f))
  // "You two" in French are a « vous »: the verb changes, not only the name.
  const where = mine(fromParty) ? 'from us' : mine(toParty) ? 'to us' : ''
  return many ? trIn(where, '{0} pay {1}', capital(f), t) : trIn(where, '{0} pays {1}', capital(f), t)
}

export function balanceLines(detail: TripDetail, money: TripMoney) {
  const currency = detail.trip.currency
  const words = (paid: number, share: number, repaid = 0, received = 0) =>
    [
      tr('paid {0}', formatMoney(Math.round(paid), currency)),
      tr('share {0}', formatMoney(Math.round(share), currency)),
      repaid ? tr('paid back {0}', formatMoney(Math.round(repaid), currency)) : null,
      received ? tr('got back {0}', formatMoney(Math.round(received), currency)) : null,
    ]
      .filter(Boolean)
      .join(' · ')
  const tagOf = (balance: number) => (Math.abs(balance) < 0.5 ? 'settled' : balance > 0 ? 'is owed' : 'owes')
  // Groups settle as one: one row per group (build 10).
  if (hasGroups(detail) && money.parties) {
    return parties(detail).map((p) => {
      const row = p.groupId
        ? money.parties!.find((x) => x.group_id === p.groupId)
        : money.parties!.find((x) => x.traveller_id === p.members[0])
      const balance = num(row?.balance) ?? 0
      const tag = tagOf(balance)
      return {
        id: p.key,
        name: p.name,
        members: p.members,
        meta: words(num(row?.paid) ?? 0, num(row?.share_of_paid) ?? 0),
        balance,
        tag: p.members.length > 1 && tag !== 'settled' ? (tag === 'is owed' ? 'are owed' : 'owe') : tag,
      }
    })
  }
  return detail.travellers.map((t) => {
    const b = money.balances.find((x) => x.traveller_id === t.id)
    const balance = num(b?.balance) ?? 0
    return {
      id: t.id,
      name: t.name,
      members: [t.id],
      meta: words(num(b?.paid) ?? 0, num(b?.share_of_paid) ?? 0, num(b?.repaid) ?? 0, num(b?.received) ?? 0),
      balance,
      tag: tagOf(balance),
    }
  })
}

export type BetweenLine = { from: string; to: string; amount: number; words: string; why: string }

/**
 * "Between you two" (option B): inside the viewer's group, who owes whom, netted per pair, with
 * the line(s) it comes from. Only the group's members see it; nothing when it's all square.
 */
export function betweenLines(detail: TripDetail, money: TripMoney, viewer: string | null): BetweenLine[] {
  const mine = partyOf(detail, viewer)
  if (!mine?.groupId) return []
  const rows = (money.between ?? []).filter((r) => r.group_id === mine.groupId)
  const net = new Map<string, number>()
  const why = new Map<string, string[]>()
  for (const r of rows) {
    if (!r.owed_by || !r.owed_to) continue
    const [a, b] = [r.owed_by, r.owed_to].sort()
    const key = `${a}|${b}`
    const signed = (r.owed_by === a ? 1 : -1) * Number(r.amount ?? 0)
    net.set(key, (net.get(key) ?? 0) + signed)
    if (r.item_id) {
      const item = detail.items.find((i) => i.id === r.item_id)
      if (item) why.set(key, [...(why.get(key) ?? []), item.name])
    }
  }
  const name = (id: string) => detail.travellers.find((t) => t.id === id)?.name ?? tr('Someone')
  return [...net.entries()].flatMap(([key, value]) => {
    if (Math.abs(value) < 0.5) return []
    const [a, b] = key.split('|')
    const [from, to] = value > 0 ? [a, b] : [b, a]
    const words =
      from === viewer
        ? tr('You owe {0}', name(to))
        : to === viewer
          ? tr('{0} owes you', name(from))
          : tr('{0} owes {1}', name(from), name(to))
    const items = why.get(key) ?? []
    return [
      {
        from,
        to,
        amount: Math.round(Math.abs(value) * 100) / 100,
        words,
        why: items.length
          ? to === viewer
            ? tr('you paid {0}', items.slice(0, 2).join(', ') + (items.length > 2 ? '…' : ''))
            : tr('{0} paid {1}', name(to), items.slice(0, 2).join(', ') + (items.length > 2 ? '…' : ''))
          : '',
      },
    ]
  })
}

/** What's paid, and how: "paid by you on 1 Sept · split between 3 · 230 $". */
export function paidLines(detail: TripDetail, viewer: string | null) {
  const n = detail.travellers.length
  return detail.items
    .filter((i) => i.status === 'paid')
    .map((i) => {
      const amount = num(detail.amounts.find((a) => a.item_id === i.id)?.actual)
      const sharedBy = detail.shares.filter((s) => s.item_id === i.id).length
      // Paid through payments (a deposit, a balance): who paid is written there, not on the line.
      const parts = i.paid_by || i.paid_each ? [] : detail.payments.filter((p) => p.item_id === i.id)
      const each = i.paid_each || (parts.length > 0 && parts.every((p) => p.paid_each))
      const payer = i.paid_by ?? parts[0]?.paid_by ?? null
      const who = each
        ? tr('each paid their own share')
        : parts.some((p) => p.paid_each || p.paid_by !== payer)
          ? tr('paid in {0} parts', parts.length)
          : payer === viewer
            ? tr('paid by you')
            : tr('paid by {0}', nameOf(detail, payer))
      const when = i.paid_on && !each ? tr(' on {0}', shortDay(i.paid_on)) : ''
      const own =
        i.actual_currency && i.actual_currency !== detail.trip.currency
          ? formatMoney(num(i.actual_amount), i.actual_currency)
          : null
      const meta = [
        `${i.is_cash ? tr('cash, ') : ''}${who}${when}`,
        sharedBy && sharedBy < n ? tr('split between {0}', sharedBy) : null,
        own,
      ]
        .filter(Boolean)
        .join(' · ')
      return { id: i.id, name: itemTitle(detail, i).title, meta, amount }
    })
}

/** Booked, not paid (yet): what's left on each line. Lines inside a package (0) aren't money. */
export function bookedLines(detail: TripDetail) {
  return detail.items
    .filter((i) => i.status === 'booked')
    .map((i) => ({
      id: i.id,
      name: itemTitle(detail, i).title,
      amount:
        num((detail.itemLeft ?? []).find((l) => l.item_id === i.id)?.left_to_pay) ??
        num(detail.amounts.find((a) => a.item_id === i.id)?.current),
    }))
    .filter((l) => (l.amount ?? 0) > 0)
}

export type LeftToPay = { id: string; name: string; amount: number; due: string | null; dueIn: number | null }

/** Budget's "What's left to pay": booked lines with something left, soonest first (no date last). */
export function leftToPayLines(
  detail: TripDetail,
  viewer: string | null,
  mode: Mode,
): { lines: LeftToPay[]; total: number; late: number } {
  const lines = detail.items
    .filter((i) => i.status === 'booked' || i.status === 'paid')
    .flatMap((i) => {
      const l = leftLine(detail, i, viewer, mode)
      if (!l || l.left <= 0 || l.leftShown <= 0) return []
      return [{ id: i.id, name: itemTitle(detail, i).title, amount: l.leftShown, due: l.due, dueIn: l.dueIn }]
    })
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
  return {
    lines,
    total: Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100,
    late: lines.filter((l) => l.dueIn !== null && l.dueIn < 0).length,
  }
}

export function repaymentLines(detail: TripDetail, money: TripMoney, viewer: string | null) {
  return money.repayments.map((r) => ({
    id: r.id,
    words:
      r.to_traveller === viewer
        ? tr('{0} paid you back', nameOf(detail, r.from_traveller))
        : r.from_traveller === viewer
          ? tr('You paid {0} back', nameOf(detail, r.to_traveller))
          : tr('{0} paid {1} back', nameOf(detail, r.from_traveller), nameOf(detail, r.to_traveller)),
    meta: [shortDay(r.paid_on), r.note].filter(Boolean).join(' · '),
    amount: Number(r.amount),
  }))
}

const COVER_CATEGORY: Record<string, string> = {
  main_transport: tr('Travel'),
  accommodation: tr('Stay'),
  local_transport: tr('Getting around'),
  activities: tr('Activities'),
  food: tr('Food'),
  insurance: tr('Insurance'),
  buffer: tr('Other'),
}

/** The Package category's meta: "covers Travel · Stay · Getting around". */
function packageCovers(detail: TripDetail): string | null {
  const cats = new Set(detail.items.filter((i) => i.package_id && i.status !== 'dropped').map((i) => i.category))
  const words = CATEGORIES.filter((c) => cats.has(c.key)).map((c) => COVER_CATEGORY[c.key])
  return words.length ? tr('covers {0}', words.join(' · ')) : null
}

/** "+ the stay, in the package", "+ 3 lines in the package" (by place). */
function inPackageWords(covered: Item[]): string | null {
  if (covered.length === 0) return null
  if (covered.length === 1) {
    const what =
      covered[0].kind === 'housing'
        ? tr('the stay')
        : covered[0].kind === 'activity'
          ? tr('the activity')
          : covered[0].kind === 'restaurant'
            ? tr('the meal')
            : tr('the transfer')
    return tr('+ {0}, in the package', what)
  }
  return tr('+ {0} lines in the package', covered.length)
}
