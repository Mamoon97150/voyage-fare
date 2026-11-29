import { tr } from '../../lib/i18n'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { FormMessage } from '../AuthForm'
import { SketchBox } from '../Sketch'
import { PayGroups } from './PayGroups'
import {
  addTraveller,
  cancelInvitation,
  inviteTraveller,
  joinLink,
  listOpenInvitations,
  removeTraveller,
  renameTraveller,
  type Invitation,
  type Traveller,
  type TripDetail,
} from '../../lib/trips'
import { sentAgo } from '../../lib/tripText'
import { useSaving } from '../../lib/useSaving'

/** Each traveller has their own share. Rename, add, or remove (when it's safe). */
export function Travellers({
  detail,
  userId,
  owner,
  onChanged,
}: {
  detail: TripDetail
  userId?: string
  owner: boolean
  onChanged: () => void
}) {
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()
  const [invites, setInvites] = useState<Invitation[]>([])
  const travellers = detail.travellers
  const tripId = detail.trip.id
  const canInvite = !detail.trip.is_demo

  const loadInvites = useCallback(() => {
    listOpenInvitations(tripId)
      .then(setInvites)
      .catch(() => setInvites([]))
  }, [tripId])
  useEffect(() => {
    let active = true
    listOpenInvitations(tripId)
      .then((list) => active && setInvites(list))
      .catch(() => active && setInvites([]))
    return () => {
      active = false
    }
  }, [tripId, travellers.length])

  async function add(event: FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (!newName.trim()) {
      setError(tr('Type a name first.'))
      return
    }
    await run(async () => {
      await addTraveller(detail.trip.id, newName.trim(), Math.max(0, ...travellers.map((t) => t.position)) + 1)
      setNewName('')
      onChanged()
    }, setError)
  }

  return (
    <>
      <SketchBox weight="strong" tape="green" className="form__sheet settings__travellers" seed={73}>
        <h2 className="sheet-title" id="travellers">
          {tr('Travellers')} <small className="sheet-title__note hand-note">{tr('each has their own share')}</small>
        </h2>
        <ul className="people">
          {travellers.map((t) => (
            <TravellerRow
              key={t.id}
              traveller={t}
              isYou={Boolean(t.user_id && t.user_id === userId)}
              isCreator={Boolean(t.user_id && t.user_id === detail.trip.created_by)}
              amOwner={owner}
              canInvite={canInvite && travellers.length > 1}
              invite={invites.find((i) => i.traveller_id === t.id)}
              onChanged={onChanged}
              onInvitesChanged={loadInvites}
            />
          ))}
        </ul>
        <form onSubmit={add} noValidate className="settings__add">
          <label htmlFor="settings-new-traveller" className="visually-hidden">
            {tr('New traveller')}
          </label>
          <input
            id="settings-new-traveller"
            className="field__input"
            placeholder={tr('Add someone: Dana')}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="button button--quiet" disabled={busy}>
            {busy ? tr('Adding…') : tr('Add')}
          </button>
        </form>
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <PayGroups detail={detail} onChanged={onChanged} />
      </SketchBox>
      {canInvite && travellers.length > 1 && (
        <p className="settings__margin-note">
          {tr('No need to invite everyone: a name is enough to count their share.')}
        </p>
      )}
    </>
  )
}

function TravellerRow({
  traveller,
  isYou,
  isCreator,
  amOwner,
  canInvite,
  invite,
  onChanged,
  onInvitesChanged,
}: {
  traveller: Traveller
  isYou: boolean
  isCreator: boolean
  amOwner: boolean
  canInvite: boolean
  invite?: Invitation
  onChanged: () => void
  onInvitesChanged: () => void
}) {
  const [mode, setMode] = useState<'view' | 'rename' | 'remove'>('view')
  const [showLink, setShowLink] = useState(false)
  const onTrip = Boolean(traveller.user_id)
  // Someone who opens the trip with their own account: only the creator removes them.
  const removable = !isYou && (!onTrip || amOwner)
  const [name, setName] = useState(traveller.name)
  const [error, setError] = useState<string>()
  const { busy, run } = useSaving()

  async function save(action: () => Promise<void>) {
    setError(undefined)
    await run(async () => {
      await action()
      setMode('view')
      onChanged()
    }, setError)
  }

  return (
    <li className="people__row">
      <div className="people__line">
        <span className={`avatar${isYou ? ' avatar--me' : ''}`} aria-hidden="true">
          {traveller.name.slice(0, 1).toUpperCase()}
        </span>
        {mode === 'rename' ? (
          <form
            className="settings__rename"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) void save(() => renameTraveller(traveller.id, name.trim()))
            }}
          >
            <input
              className="field__input people__input"
              aria-label={tr('New name for {0}', traveller.name)}
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="button button--quiet" disabled={busy}>
              {tr('Save')}
            </button>
          </form>
        ) : (
          <span className="people__name">
            <b>{traveller.name}</b>
            <TravellerState isYou={isYou} isCreator={isCreator} onTrip={onTrip} invite={invite} canInvite={canInvite} />
          </span>
        )}
        {mode === 'view' && (
          <>
            <button
              type="button"
              className="place__edit"
              onClick={() => setMode('rename')}
              aria-label={tr('Rename {0}', traveller.name)}
            >
              {tr('Rename')}
            </button>
            {removable && (
              <button
                type="button"
                className="people__remove"
                onClick={() => setMode('remove')}
                aria-label={tr('Remove {0}', traveller.name)}
              >
                ✕
              </button>
            )}
          </>
        )}
        {mode === 'rename' && (
          <button type="button" className="place__edit" onClick={() => setMode('view')}>
            {tr('Cancel')}
          </button>
        )}
      </div>
      {mode === 'view' && canInvite && !onTrip && (
        <InviteActions
          traveller={traveller}
          invite={invite}
          open={showLink}
          onOpen={setShowLink}
          onInvitesChanged={onInvitesChanged}
        />
      )}
      {mode === 'remove' && (
        <div className="confirm-delete">
          <p className="field__hint">
            {tr('Their share is spread over the others.')}
            {onTrip ? tr(' {0} won’t see the trip any more.', traveller.name) : ''}
          </p>
          <div className="add-item__actions">
            <button type="button" className="button button--quiet" onClick={() => setMode('view')} disabled={busy}>
              {tr('Keep')} {traveller.name}
            </button>
            <button
              type="button"
              className="button button--danger"
              onClick={() => void save(() => removeTraveller(traveller.id))}
              disabled={busy}
            >
              {busy ? tr('Removing…') : tr('Yes, remove {0}', traveller.name)}
            </button>
          </div>
        </div>
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </li>
  )
}

/** Where a traveller stands: small caps for the status, handwriting for the detail. */
function TravellerState({
  isYou,
  isCreator,
  onTrip,
  invite,
  canInvite,
}: {
  isYou: boolean
  isCreator: boolean
  onTrip: boolean
  invite?: Invitation
  canInvite: boolean
}) {
  if (isYou) return <small className="people__state">{isCreator ? tr('You · created the trip') : tr('You')}</small>
  if (onTrip)
    return (
      <>
        <small className="people__state people__state--in">{tr('On the trip')}</small>
        <span className="people__hand">{tr('opens it on their phone')}</span>
      </>
    )
  if (invite)
    return (
      <>
        <small className="people__state people__state--wait">{tr('Invited')}</small>
        <span className="people__hand">
          {sentAgo(invite.created_at)}
          {tr(', not opened yet')}
        </span>
      </>
    )
  if (!canInvite) return null
  return <small className="people__state">{tr('Not invited yet')}</small>
}

/** "Invite" opens the link right there; an invited name can get it again or cancel it. */
function InviteActions({
  traveller,
  invite,
  open,
  onOpen,
  onInvitesChanged,
}: {
  traveller: Traveller
  invite?: Invitation
  open: boolean
  onOpen: (open: boolean) => void
  onInvitesChanged: () => void
}) {
  const [link, setLink] = useState<string>()
  const { busy, run } = useSaving()
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string>()

  async function getLink() {
    setError(undefined)
    await run(async () => {
      const { token } = await inviteTraveller(traveller.id)
      setLink(joinLink(token))
      onOpen(true)
      onInvitesChanged()
    }, setError)
  }

  async function cancel() {
    setError(undefined)
    await run(async () => {
      await cancelInvitation(traveller.id)
      setLink(undefined)
      onOpen(false)
      onInvitesChanged()
    }, setError)
  }

  async function share() {
    if (!link) return
    const text = tr('Join our trip on Voyage Fare: you’re {0} on it.', traveller.name)
    if (navigator.share) {
      try {
        await navigator.share({ title: tr('Voyage Fare'), text, url: link })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    await copy()
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError(tr('Couldn’t copy it: select the link and copy it by hand.'))
    }
  }

  return (
    <div className="invite">
      {!open && (
        <div className="invite__buttons">
          {invite ? (
            <>
              <button type="button" className="button button--small" onClick={getLink} disabled={busy}>
                {tr('Send the link again')}
              </button>
              <button type="button" className="button button--small" onClick={cancel} disabled={busy}>
                {tr('Cancel the invite')}
              </button>
            </>
          ) : (
            <button type="button" className="button button--small invite__open" onClick={getLink} disabled={busy}>
              {busy ? tr('Making the link…') : tr('Invite')}
            </button>
          )}
        </div>
      )}
      {open && link && (
        <div className="invite__box">
          <p>
            {tr('Send')} {traveller.name} {tr('this link. When they open it and sign in, they join the trip')}{' '}
            <b>
              {tr('as')} {traveller.name}
            </b>
            {tr(', and see their own share.')}
          </p>
          <input
            className="invite__link"
            readOnly
            value={link}
            aria-label={tr('Link for {0}', traveller.name)}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="invite__row">
            <button type="button" className="button button--primary" onClick={share}>
              {tr('Share…')}
            </button>
            <button type="button" className="button button--quiet" onClick={copy}>
              {copied ? tr('Copied ✓') : tr('Copy')}
            </button>
          </div>
          <span className="invite__arrow">{tr('↑ WhatsApp, Messages, mail…')}</span>
          <p className="people__hand">{tr('works once · for 14 days · you can cancel it')}</p>
          <div className="invite__buttons">
            <button type="button" className="link-button" onClick={() => onOpen(false)}>
              {tr('Done')}
            </button>
            <span aria-hidden="true"> · </span>
            <button type="button" className="link-button" onClick={cancel} disabled={busy}>
              {tr('Cancel the invite')}
            </button>
          </div>
        </div>
      )}
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  )
}
