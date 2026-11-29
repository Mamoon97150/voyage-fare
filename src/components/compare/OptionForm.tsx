import { tr } from '../../lib/i18n'
import { useState, type FormEvent } from 'react'
import { amountForInput, NO_AMOUNT, parseAmount } from '../../lib/money'
import { detailsOf, type OptionDetails, type Way } from '../../lib/options'
import type { ItemKind, OptionInput, RoomInput, TicketMode, Traveller, TripOption } from '../../lib/trips'
import { useRate } from '../../lib/rates'
import { MODES } from '../../lib/tripView'
import { FormMessage } from '../AuthForm'
import { FormActions } from '../FormActions'
import { CurrencyPicker, RateField } from '../RateField'
import { roomsTotal, type RoomDraft } from '../../lib/rooms'
import { RoomsEditor } from './RoomsEditor'
import { whereText } from '../../lib/itemDetails'
import { useSaving } from '../../lib/useSaving'
import { CityField } from '../CityField'
import { rememberedSpots, searchSpots, type CityValue } from '../../lib/places'
import { LinkReader, PhotoPicker } from './OptionExtras'
import { usePhoto } from '../../lib/usePhoto'

const STAY_TYPES = [tr('Hotel'), tr('Apartment'), tr('House'), tr('Guesthouse'), tr('Hostel'), tr('Room')]

/**
 * Add or change one candidate (mockup 10's form for journeys, mockup 2's details for stays).
 * Only the name is needed; the price can wait (it's then an idea, shown with a dash).
 */
export function OptionForm({
  kind,
  roundTrip,
  defaultMode,
  currency,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
  onDeleteLine,
  travellers = [],
  initialRooms = [],
  near = null,
  tripId,
}: {
  kind: ItemKind
  roundTrip: boolean
  defaultMode: TicketMode
  currency: string
  initial?: TripOption
  submitLabel: string
  onSubmit: (input: OptionInput) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
  /** The line's only option: the whole line can go instead of staying empty (28 Nov). */
  onDeleteLine?: () => Promise<void>
  /** For a stay by room: who can sleep where, and the option's rooms so far. */
  travellers?: Traveller[]
  initialRooms?: RoomInput[]
  /** The place's position: its spots are searched first (maps-v6). */
  near?: { latitude: number; longitude: number } | null
  /** For keeping your own photo in the trip's files. Without it, no photo. */
  tripId?: string
}) {
  const d0: OptionDetails = initial ? detailsOf(initial) : {}
  const journey = kind === 'transport'
  const stay = kind === 'housing'
  // Name and place in one (28 Nov).
  const oneField = stay || kind === 'activity' || kind === 'restaurant'
  const [name, setName] = useState(initial?.name ?? '')
  const [two, setTwo] = useState(Boolean(d0.prices))
  const [price, setPrice] = useState(
    amountForInput(initial?.amount === undefined ? null : initial.amount === null ? null : Number(initial.amount)),
  )
  const [priceOut, setPriceOut] = useState(amountForInput(d0.prices?.[0]))
  const [priceBack, setPriceBack] = useState(amountForInput(d0.prices?.[1]))
  const [mode, setMode] = useState<TicketMode>(d0.mode ?? defaultMode)
  const [out, setOut] = useState<Way>(d0.out ?? {})
  const [back, setBack] = useState<Way>(d0.back ?? {})
  const [bag, setBag] = useState<boolean | undefined>(d0.bag)
  const [refundable, setRefundable] = useState<boolean | undefined>(d0.refundable)
  const [type, setType] = useState(d0.type ?? '')
  const [looks, setLooks] = useState(d0.looks ?? 0)
  const [location, setLocation] = useState(d0.location ?? '')
  const [breakfast, setBreakfast] = useState<boolean | undefined>(d0.breakfast)
  const [freeCancellation, setFreeCancellation] = useState<boolean | undefined>(d0.freeCancellation)
  const [note, setNote] = useState(initial?.note ?? '')
  const [link, setLink] = useState(initial?.link ?? '')
  const [place, setPlace] = useState<CityValue>({
    name: initial?.location_name ?? '',
    country: null,
    latitude: initial?.latitude ?? null,
    longitude: initial?.longitude ?? null,
    googleId: initial?.google_place_id ?? null,
  })
  const [photoUrl, setPhotoUrl] = useState<string | null>(initial?.photo_url ?? null)
  const ownPhoto = usePhoto(initial?.photo_path ? { photo_url: null, photo_path: initial.photo_path } : null)
  const [photo, setPhoto] = useState<{ file: File; tripId: string } | 'remove' | undefined>()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string>()
  const { busy, run } = useSaving()
  const id = initial?.id ?? 'new'
  const [byRoom, setByRoom] = useState(initialRooms.length > 0)
  const [rooms, setRooms] = useState<RoomDraft[]>(
    initialRooms.length
      ? initialRooms.map((r) => ({ name: r.name, price: amountForInput(r.amount), occupants: r.occupants }))
      : [
          { name: tr('Room 1'), price: '', occupants: [] },
          { name: tr('Room 2'), price: '', occupants: [] },
        ],
  )
  const rate = useRate(currency, initial?.currency ?? currency, initial ? Number(initial.rate) : 1)
  const plane = journey && mode === 'plane'

  /** What's typed so far, for the "≈ in the trip's currency" line. */
  const typedAmount = () => {
    if (stay && byRoom) return roomsTotal(rooms)
    if (journey && roundTrip && two) {
      const a = parseAmount(priceOut)
      const b = parseAmount(priceBack)
      return a !== null && b !== null ? a + b : null
    }
    return parseAmount(price)
  }

  function placeToSave() {
    const where = oneField
      ? whereText(name, place, {
          name: initial?.name ?? '',
          where: initial?.location_name ?? null,
          latitude: initial?.latitude ?? null,
          longitude: initial?.longitude ?? null,
          googleId: initial?.google_place_id ?? null,
        })
      : place.name.trim()
    return where ? { ...place, name: where } : null
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFormError(undefined)
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = journey ? tr('Who runs it? An airline, a bus company…') : tr('Give it a name.')
    let amount: number | null = null
    let prices: [number, number] | undefined
    if (journey && roundTrip && two) {
      const a = priceOut.trim() ? parseAmount(priceOut) : null
      const b = priceBack.trim() ? parseAmount(priceBack) : null
      if (priceOut.trim() && a === null) found.priceOut = tr('Enter an amount, like 890.')
      if (priceBack.trim() && b === null) found.priceBack = tr('Enter an amount, like 800.')
      if (a !== null && b !== null) {
        prices = [a, b]
        amount = a + b
      } else if (a !== null || b !== null) found.priceBack = tr('Both tickets need a price, or neither for now.')
    } else if (stay && byRoom) {
      amount = roomsTotal(rooms)
      if (amount === null) found.rooms = tr('Each room needs its price, like 640.')
    } else {
      amount = price.trim() ? parseAmount(price) : null
      if (price.trim() && amount === null) found.price = tr('Enter an amount, like 1 200 or 1 200,50.')
    }
    const foreign = rate.currency !== currency
    if (foreign && amount !== null && rate.rate === null)
      found.rate = rate.unreadable
        ? tr('That rate doesn’t look right: type it like 1,1531.')
        : tr('What’s the rate? 1 {0} is how many {1}?', rate.currency, currency)
    setErrors(found)
    if (Object.keys(found).length) return

    const clean = (w: Way): Way | undefined => {
      const v: Way = {}
      for (const [k, val] of Object.entries(w))
        if (val !== '' && val !== undefined)
          (v as Record<string, unknown>)[k] = typeof val === 'string' ? val.trim() : val
      return Object.keys(v).length ? v : undefined
    }
    const details: OptionDetails = journey
      ? {
          mode,
          ...(prices ? { prices } : {}),
          ...(clean(out) ? { out: clean(out) } : {}),
          ...(roundTrip && clean(back) ? { back: clean(back) } : {}),
          ...(plane && bag !== undefined ? { bag } : {}),
          ...(refundable !== undefined ? { refundable } : {}),
        }
      : stay
        ? {
            ...(type.trim() ? { type: type.trim() } : {}),
            ...(looks ? { looks } : {}),
            ...(location.trim() ? { location: location.trim() } : {}),
            ...(breakfast !== undefined ? { breakfast } : {}),
            ...(freeCancellation !== undefined ? { freeCancellation } : {}),
          }
        : {}

    await run(async () => {
      await onSubmit({
        name: name.trim(),
        amount,
        ...(stay && byRoom
          ? {
              rooms: rooms.map((r) => ({
                name: r.name.trim(),
                amount: parseAmount(r.price) as number,
                occupants: r.occupants,
              })),
            }
          : stay && initialRooms.length
            ? { rooms: null }
            : {}),
        currency: foreign && rate.rate !== null ? rate.currency : currency,
        rate: foreign && rate.rate !== null ? rate.rate : 1,
        details,
        link: link.trim() || null,
        note: note.trim() || null,
        ...(journey ? {} : { place: placeToSave(), photoUrl, ...(photo ? { photo } : {}) }),
      })
    }, setFormError)
  }

  const text = (
    key: string,
    label: string,
    value: string,
    set: (v: string) => void,
    extra: Record<string, unknown> = {},
  ) => (
    <div className={`field${errors[key] ? ' field--error' : ''}`}>
      <label htmlFor={`${id}-${key}`} className="field__label">
        {label}
      </label>
      <input
        id={`${id}-${key}`}
        className="field__input"
        value={value}
        onChange={(e) => set(e.target.value)}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
        {...extra}
      />
      {errors[key] && (
        <p id={`${id}-${key}-error`} className="field__error">
          {errors[key]}
        </p>
      )}
    </div>
  )

  const money = (key: string, label: string, value: string, set: (v: string) => void) => (
    <div className={`field${errors[key] ? ' field--error' : ''}`}>
      <label htmlFor={`${id}-${key}`} className="field__label">
        {label}
      </label>
      <div className="field__box">
        <input
          id={`${id}-${key}`}
          className="field__input num"
          inputMode="decimal"
          placeholder={NO_AMOUNT}
          value={value}
          onChange={(e) => set(e.target.value)}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
        />
        <CurrencyPicker id={`${id}-${key}-currency`} rate={rate} label={tr('{0}: currency', label)} />
      </div>
      {errors[key] && (
        <p id={`${id}-${key}-error`} className="field__error">
          {errors[key]}
        </p>
      )}
    </div>
  )

  const yesNo = (key: string, label: string, value: boolean | undefined, set: (v: boolean | undefined) => void) => (
    <div className="yesno" role="radiogroup" aria-label={label}>
      <span className="yesno__label">{label}</span>
      {([tr('Yes'), tr('No')] as const).map((answer) => {
        const v = answer === 'Yes'
        return (
          <button
            key={answer}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => set(value === v ? undefined : v)}
            id={`${id}-${key}-${answer}`}
          >
            {answer}
          </button>
        )
      })}
    </div>
  )

  const wayFields = (label: string, way: Way, set: (w: Way) => void, key: string) => (
    <fieldset className="way-fields">
      <legend className="sheet-title">{label}</legend>
      {plane && (
        <div className="row2">
          {text(
            `${key}-from`,
            tr('From airport'),
            way.fromAirport ?? '',
            (v) => set({ ...way, fromAirport: v.toUpperCase() }),
            { placeholder: 'SXM', maxLength: 4 },
          )}
          {text(
            `${key}-to`,
            tr('To airport'),
            way.toAirport ?? '',
            (v) => set({ ...way, toAirport: v.toUpperCase() }),
            {
              placeholder: 'CTG',
              maxLength: 4,
            },
          )}
        </div>
      )}
      <div className="row3">
        {text(`${key}-leaves`, tr('Leaves'), way.leaves ?? '', (v) => set({ ...way, leaves: v }), { type: 'time' })}
        {text(`${key}-arrives`, tr('Arrives'), way.arrives ?? '', (v) => set({ ...way, arrives: v }), { type: 'time' })}
        <div className="field">
          <label htmlFor={`${id}-${key}-stops`} className="field__label">
            {tr('Stops')}
          </label>
          <select
            id={`${id}-${key}-stops`}
            className="field__input"
            value={way.stops === undefined ? '' : String(way.stops)}
            onChange={(e) => set({ ...way, stops: e.target.value === '' ? undefined : Number(e.target.value) })}
          >
            <option value="">—</option>
            <option value="0">{tr('Direct')}</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3+</option>
          </select>
        </div>
      </div>
      {(way.stops ?? 0) > 0 &&
        text(`${key}-via`, tr('Via'), way.via ?? '', (v) => set({ ...way, via: v }), { placeholder: tr('Panama') })}
    </fieldset>
  )

  return (
    <form onSubmit={submit} noValidate className="option-form">
      {formError && <FormMessage tone="error">{formError}</FormMessage>}
      {!journey && (
        <LinkReader
          id={id}
          link={link}
          onLink={setLink}
          onFound={(f) => {
            if (f.name && !name.trim()) setName(f.name)
            if (f.image) setPhotoUrl(f.image)
            if (f.latitude !== null && f.longitude !== null)
              setPlace({
                name: f.place ?? f.name ?? tr('Pinned'),
                country: null,
                latitude: f.latitude,
                longitude: f.longitude,
              })
            if (f.price !== null && f.currency === currency && !price.trim()) setPrice(amountForInput(f.price))
          }}
        />
      )}
      {oneField ? (
        <CityField
          id={`${id}-name`}
          label={stay ? tr('Name of the place') : tr('Name')}
          value={{ ...place, name }}
          onChange={(v) => {
            setName(v.name)
            setPlace((p) => ({ ...v, name: p.name }))
          }}
          placeholder={stay ? tr('Casa Lola') : tr('Rosario islands')}
          error={errors.name}
          autoFocus
          naming
          search={(q, signal) => searchSpots(q, near, signal)}
          known={(q) => rememberedSpots(q, near)}
          google={{ near }}
          readLinks
          looking={tr('looking for it nearby…')}
          hint={
            place.latitude === null ? tr('To pin it: pick it from the list, or paste a Google Maps link.') : undefined
          }
        />
      ) : (
        text('name', journey ? tr('Airline or company') : tr('Name'), name, setName, {
          autoFocus: true,
          placeholder: journey ? tr('Copa') : tr('Rosario islands'),
        })
      )}

      {journey && (
        <div className="field">
          <label htmlFor={`${id}-mode`} className="field__label">
            {tr('By')}
          </label>
          <select
            id={`${id}-mode`}
            className="field__input"
            value={mode}
            onChange={(e) => setMode(e.target.value as TicketMode)}
          >
            {(Object.keys(MODES) as TicketMode[]).map((m) => (
              <option key={m} value={m}>
                {MODES[m].icon} {MODES[m].label}
              </option>
            ))}
          </select>
        </div>
      )}

      {journey && roundTrip && (
        <div className="switch" role="radiogroup" aria-label={tr('Tickets')}>
          <button type="button" role="radio" aria-checked={!two} onClick={() => setTwo(false)}>
            {tr('One round trip')}
          </button>
          <button type="button" role="radio" aria-checked={two} onClick={() => setTwo(true)}>
            {tr('Two one-ways')}
          </button>
        </div>
      )}

      {journey && roundTrip && two ? (
        <div className="row2">
          {money('priceOut', tr('Price out'), priceOut, setPriceOut)}
          {money('priceBack', tr('Price back'), priceBack, setPriceBack)}
        </div>
      ) : stay && byRoom ? null : (
        money('price', journey ? tr('Price for everyone') : tr('Price'), price, setPrice)
      )}
      {stay && travellers.length > 1 && (
        <>
          <div className="switch" role="radiogroup" aria-label={tr('How the stay is split')}>
            <button type="button" role="radio" aria-checked={!byRoom} onClick={() => setByRoom(false)}>
              {tr('One price')}
            </button>
            <button type="button" role="radio" aria-checked={byRoom} onClick={() => setByRoom(true)}>
              {tr('By room')}
            </button>
          </div>
          {byRoom ? (
            <RoomsEditor
              id={id}
              rooms={rooms}
              onRooms={setRooms}
              travellers={travellers}
              currency={rate.currency}
              error={errors.rooms}
            />
          ) : (
            <p className="field__hint">{tr('Split equally. A hotel with a room each? Choose “By room”.')}</p>
          )}
        </>
      )}
      <RateField id={`${id}-rate`} rate={rate} amount={typedAmount()} error={errors.rate} />

      {journey && (
        <>
          {wayFields(roundTrip ? tr('Out') : tr('The journey'), out, setOut, 'out')}
          {roundTrip && wayFields(tr('Back'), back, setBack, 'back')}
          {plane && yesNo('bag', tr('Checked bag included'), bag, setBag)}
          {yesNo('refundable', tr('Refundable'), refundable, setRefundable)}
        </>
      )}

      {stay && (
        <>
          {text('type', tr('Type'), type, setType, { list: `${id}-types`, placeholder: tr('Apartment') })}
          <datalist id={`${id}-types`}>
            {STAY_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <div className="looks" role="radiogroup" aria-label={tr('Looks, 1 to 5')}>
            <span className="yesno__label">{tr('Looks')}</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={looks === n}
                aria-label={tr('{0} out of 5', n)}
                className={n <= looks ? 'looks__star looks__star--on' : 'looks__star'}
                onClick={() => setLooks(looks === n ? 0 : n)}
              >
                ★
              </button>
            ))}
          </div>
          {text('location', tr('The area, in your words'), location, setLocation, {
            placeholder: tr('Great area, lots of stairs'),
          })}
          {yesNo('breakfast', tr('Breakfast'), breakfast, setBreakfast)}
          {yesNo('cancel', tr('Free cancellation'), freeCancellation, setFreeCancellation)}
        </>
      )}

      {!journey && !oneField && (
        <CityField
          id={`${id}-where`}
          label={tr('Where (optional)')}
          value={place}
          onChange={setPlace}
          placeholder={tr('search it, or paste a Google Maps link')}
          search={(q, signal) => searchSpots(q, near, signal)}
          known={(q) => rememberedSpots(q, near)}
          google={{ near }}
          readLinks
          looking={tr('looking for it nearby…')}
          hint={
            place.name && place.latitude === null ? tr('Not on the map: pick it from the list to pin it.') : undefined
          }
        />
      )}
      {!journey && tripId && (
        <PhotoPicker
          id={id}
          shown={photo === 'remove' ? null : (ownPhoto ?? photoUrl)}
          onFile={(file) => setPhoto({ file, tripId })}
          onRemove={() => {
            setPhotoUrl(null)
            setPhoto(ownPhoto || initial?.photo_path ? 'remove' : undefined)
          }}
        />
      )}

      {text('note', tr('Note'), note, setNote, {
        placeholder: journey ? tr('Short stop, good times') : tr('Why it’s on the list'),
      })}
      {journey && text('link', tr('Link'), link, setLink, { type: 'url', placeholder: 'https://…', inputMode: 'url' })}

      <FormActions
        busy={busy}
        submitLabel={submitLabel}
        onCancel={onCancel}
        onDelete={onDelete}
        deleteName={initial?.name}
        deleteNote={
          onDeleteLine
            ? tr(
                'It’s the only option. Delete the whole line, with its payments, or only the option: the line stays, to decide. This can’t be undone.',
              )
            : undefined
        }
        deleteMore={onDeleteLine ? { label: tr('Delete the whole line'), onDelete: onDeleteLine } : undefined}
      />
    </form>
  )
}
