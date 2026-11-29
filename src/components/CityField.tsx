import { tr } from '../lib/i18n'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  isShortMapsLink,
  rememberedPlaces,
  searchPlaces,
  spotFromLink,
  type CityValue,
  type PlaceSuggestion,
} from '../lib/places'
import { previewLink } from '../lib/trips'
import { googleAvailable, googlePick, googleSuggest, newSession } from '../lib/googlePlaces'

/**
 * Type a city, pick it from the suggestions: that gives its coordinates for the map.
 * A city that isn't in the list can still be typed and kept; it just won't be on the map.
 * suggestNow: show suggestions for the name already there (a place that isn't on the map yet).
 * While it looks, it says so; a search done before is instant (16 Nov: "the picker took long").
 */
export function CityField({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
  error,
  autoFocus,
  suggestNow = false,
  search = searchPlaces,
  known: knownFor = rememberedPlaces,
  readLinks = false,
  looking: lookingWord = tr('looking for it on the map…'),
  google,
  naming = false,
  plain = false,
}: {
  id: string
  label: ReactNode
  value: CityValue
  onChange: (value: CityValue) => void
  placeholder?: string
  hint?: string
  error?: string
  autoFocus?: boolean
  suggestNow?: boolean
  /** Spots instead of cities (a line's "Where", maps-v6). */
  search?: (query: string, signal?: AbortSignal) => Promise<PlaceSuggestion[]>
  known?: (query: string) => PlaceSuggestion[] | undefined
  /** A pasted Google Maps link gives the spot straight away. */
  readLinks?: boolean
  looking?: string
  /**
   * Google Maps as the second search (17 Nov): when the free search finds nothing, or on "More on
   * Google Maps". Only for a line's "Where" (near = the place, to look around it first).
   */
  google?: { near: { latitude: number; longitude: number } | null }
  /**
   * The field is a line's name and its place in one (28 Nov): any words do, renaming keeps the pin,
   * and Google Maps is only asked on the button (most names aren't places).
   */
  naming?: boolean
  /** Just a text field: this kind of line isn't somewhere. */
  plain?: boolean
}) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [fromGoogle, setFromGoogle] = useState(false)
  const [googleOn, setGoogleOn] = useState(false)
  const [googleError, setGoogleError] = useState<string>()
  const session = useRef('')
  // What was just picked on Google Maps: shown for now, never saved (Google's names can't be kept).
  const [picked, setPicked] = useState<{ name: string; detail: string; googleId?: string; latitude: number }>()
  // The pick under way: a newer pick, or other words that search again, make its answer too late.
  const pickNo = useRef(0)
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  })
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!google) return
    let live = true
    void googleAvailable().then((ok) => live && setGoogleOn(ok))
    return () => {
      live = false
    }
  }, [google])
  const nearRef = useRef(google?.near ?? null)
  useEffect(() => {
    nearRef.current = google?.near ?? null
  })
  const googleOnRef = useRef(false)
  useEffect(() => {
    googleOnRef.current = googleOn
  })
  const [open, setOpen] = useState(false)
  const [nothing, setNothing] = useState(false)
  const [again, setAgain] = useState(0)
  const [active, setActive] = useState(-1)
  const [looking, setLooking] = useState(false)
  const typed = useRef(suggestNow)
  // The search can change with each render (a closure): the latest one is used, without searching again.
  const searchRef = useRef({ search, knownFor })
  useEffect(() => {
    searchRef.current = { search, knownFor }
  })
  const listId = useId()

  useEffect(() => {
    if (plain || !typed.current) return
    const query = value.name
    if (query.trim().length < 2) return
    const show = (found: PlaceSuggestion[]) => {
      setSuggestions(found)
      setFromGoogle(false)
      setGoogleError(undefined)
      setActive(-1)
      setOpen(found.length > 0)
      setLooking(false)
      // Nothing in the free search: ask Google Maps straight away.
      setNothing(found.length === 0)
      if (!naming && found.length === 0 && googleOnRef.current) void askGoogle(query, controller.signal)
    }
    if (readLinks && /^https?:\/\//i.test(query.trim())) return
    const known = searchRef.current.knownFor(query)
    const controller = new AbortController()
    const timer = setTimeout(
      () => {
        if (known) return show(known)
        setLooking(true)
        searchRef.current
          .search(query, controller.signal)
          .then(show)
          .catch((e: Error) => {
            if (e.name === 'AbortError') return
            setSuggestions([]) // no suggestions: the typed name still works
            setLooking(false)
            setNothing(true)
          })
      },
      known ? 0 : naming ? 400 : 150,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [value.name, readLinks, plain, naming, again])

  async function askGoogle(query: string, signal?: AbortSignal) {
    session.current ||= newSession()
    setLooking(true)
    setNothing(false)
    try {
      const found = await googleSuggest(query, nearRef.current, session.current)
      if (signal?.aborted) return
      setSuggestions(found)
      setFromGoogle(true)
      setActive(-1)
      setOpen(found.length > 0)
      setGoogleError(found.length ? undefined : tr('Not on Google Maps either: keep the name as it is.'))
    } catch (e) {
      if (!signal?.aborted) setGoogleError((e as Error).message)
    } finally {
      if (!signal?.aborted) setLooking(false)
    }
  }

  function pick(s: PlaceSuggestion) {
    typed.current = false
    setOpen(false)
    setGoogleError(undefined)
    setNothing(false)
    const no = ++pickNo.current
    if (!s.googleId) {
      setPicked(naming ? { name: s.name, detail: s.detail, latitude: s.latitude } : undefined)
      onChange({ name: s.name, country: s.country, latitude: s.latitude, longitude: s.longitude, googleId: null })
      return
    }
    // From Google Maps: the person's own words stay the name (Google's names aren't copied); the
    // position is asked once, and its place ID kept so it can be fetched again later.
    const name = value.name
    const placeId = s.googleId
    const token = session.current
    session.current = ''
    setLooking(true)
    setPicked({ name: s.name, detail: s.detail ?? '', googleId: s.googleId, latitude: NaN })
    onChange({ name, country: null, latitude: null, longitude: null, googleId: null })
    googlePick(placeId, token)
      .then((at) => {
        if (no !== pickNo.current) return
        // The words may have been changed while the position came.
        latest.current = {
          name: latest.current.name,
          country: null,
          latitude: at.latitude,
          longitude: at.longitude,
          googleId: placeId,
        }
        onChange(latest.current)
      })
      .catch((e: Error) => {
        if (no !== pickNo.current) return
        setPicked(undefined)
        setGoogleError(e.message)
      })
      .finally(() => no === pickNo.current && setLooking(false))
  }

  /** Forget the place picked on Google Maps, keep the words, and look again. */
  function another() {
    pickNo.current++
    setPicked(undefined)
    setSuggestions([])
    setLooking(false)
    onChange({ ...value, country: null, latitude: null, longitude: null, googleId: null })
    input.current?.focus()
    if (naming) {
      typed.current = true
      setAgain((n) => n + 1)
    } else if (value.name.trim().length >= 2) void askGoogle(value.name)
  }

  const describedBy = [error ? `${id}-error` : hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined
  const pinned = !plain && value.latitude !== null && value.name
  // A link read elsewhere in the form can move the pin: then this isn't the place picked here.
  const said =
    picked &&
    (value.latitude === null
      ? looking
      : picked.googleId
        ? value.googleId === picked.googleId
        : value.latitude === picked.latitude)
      ? picked
      : undefined

  return (
    <div className={`field${error ? ' field--error' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <div className="field__box">
        <input
          ref={input}
          id={id}
          className="field__input"
          role={plain ? undefined : 'combobox'}
          aria-expanded={plain ? undefined : open}
          aria-controls={plain ? undefined : listId}
          aria-autocomplete={plain ? undefined : 'list'}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value.name}
          onChange={(e) => {
            if (plain) return onChange({ ...value, name: e.target.value })
            setNothing(false)
            setGoogleError(undefined)
            const link = readLinks && /^https?:\/\//i.test(e.target.value.trim())
            // Picked on Google Maps: the words are the person's, writing them better keeps the pin.
            if (
              (picked || latest.current.googleId || (naming && latest.current.latitude !== null)) &&
              !link &&
              e.target.value.trim()
            ) {
              typed.current = false
              latest.current = { ...latest.current, name: e.target.value }
              return onChange(latest.current)
            }
            pickNo.current++
            setPicked(undefined)
            typed.current = true
            if (e.target.value.trim().length < 2) {
              setSuggestions([])
              setOpen(false)
              setLooking(false)
            }
            // A Google Maps link carries its spot: taken as it is, nothing searched.
            const fromLink = readLinks ? spotFromLink(e.target.value) : null
            if (fromLink) {
              typed.current = false
              setOpen(false)
              return onChange(fromLink)
            }
            // A short link from Google Maps' Share button: the server follows it to the spot.
            if (readLinks && isShortMapsLink(e.target.value)) {
              typed.current = false
              setOpen(false)
              setLooking(true)
              const no = pickNo.current
              const link = e.target.value.trim()
              onChange({ name: link, country: null, latitude: null, longitude: null })
              previewLink(link)
                .then((p) => {
                  if (no !== pickNo.current) return
                  onChange(
                    p.latitude !== null && p.longitude !== null
                      ? {
                          name: p.name ?? tr('Pinned spot'),
                          country: null,
                          latitude: p.latitude,
                          longitude: p.longitude,
                        }
                      : { name: '', country: null, latitude: null, longitude: null },
                  )
                })
                .catch(
                  () => no === pickNo.current && onChange({ name: '', country: null, latitude: null, longitude: null }),
                )
                .finally(() => no === pickNo.current && setLooking(false))
              return
            }
            // Typing again forgets the picked place's position.
            onChange({ name: e.target.value, country: null, latitude: null, longitude: null, googleId: null })
          }}
          // A tap on a phone blurs the field before the click lands: give it time.
          onBlur={() =>
            setTimeout(() => {
              setOpen(false)
              setLooking(false)
            }, 300)
          }
          onFocus={() => suggestions.length && typed.current && setOpen(true)}
          onKeyDown={(e) => {
            if (!open) return
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, suggestions.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && active >= 0) {
              e.preventDefault()
              pick(suggestions[active])
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
        {pinned && (
          <span className="field__pin" title={tr('On the map')}>
            ◉
          </span>
        )}
      </div>
      {looking && !open && (
        <p className="suggest suggest__looking" role="status">
          {lookingWord}
        </p>
      )}
      {open && !plain && (
        <ul id={listId} role="listbox" className="suggest">
          {suggestions.map((s, i) => (
            <li
              key={`${s.name}-${s.detail}`}
              id={`${listId}-${i}`}
              role="option"
              aria-label={s.detail ? `${s.name}, ${s.detail}` : s.name}
              aria-selected={i === active}
              className={i === active ? 'suggest__item suggest__item--on' : 'suggest__item'}
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(s)}
            >
              {s.name}
              {s.detail && <small> · {s.detail}</small>}
            </li>
          ))}
          {fromGoogle && (
            <li role="presentation" className="suggest__credit">
              {tr('from')} <span translate="no">Google Maps</span>
            </li>
          )}
        </ul>
      )}
      {!plain && googleOn && !fromGoogle && (open || (naming && nothing && !pinned && !looking)) && (
        <button
          type="button"
          className="suggest__more"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void askGoogle(value.name)}
        >
          {open ? tr('Not in the list? Look on ') : tr('Is it a place? Look on ')}
          <span translate="no">Google Maps</span>
        </button>
      )}
      {!plain && (picked || value.googleId || (naming && pinned)) && !open && (
        <div className="field__picked">
          {said && (
            <p className="field__hint" role="status">
              {pinned ? tr('Pinned: ') : tr('Found: ')}
              <strong>{said.name}</strong>
              {said.detail && ` · ${said.detail}`}
              {said.googleId && (
                <>
                  {' · '}
                  <span translate="no">Google Maps</span>
                </>
              )}
            </p>
          )}
          {pinned && <p className="field__hint">{tr('Name it as you like above: the pin stays.')}</p>}
          <button type="button" className="suggest__more" onClick={another}>
            {tr('Not this one? Look again')}
          </button>
        </div>
      )}
      {googleError && !open && !plain && <p className="field__hint">{googleError}</p>}
      {error ? (
        <p id={`${id}-error`} className="field__error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="field__hint">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
