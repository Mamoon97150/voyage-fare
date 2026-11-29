import { tr } from '../lib/i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { FormMessage, TextField } from '../components/AuthForm'
import { SketchBox } from '../components/Sketch'
import { useAuth } from '../lib/authContext'
import {
  LEAKED_PASSWORD,
  MIN_PASSWORD,
  checkEmail,
  checkFirstName,
  checkPassword,
  explainAuthError,
  onlyErrors,
  type FieldErrors,
} from '../lib/authForm'
import { isPwned } from '../lib/pwned'
import { supabase } from '../lib/supabase'
import { removeFilesOfMyOwnTrips } from '../lib/trips'

/**
 * Your account (mockup 9): your first name, your email (and changing it), a new password, sign
 * out, and deleting the account (sign-in polish, 15 Nov).
 */
export function Account() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const user = session?.user
  const [firstName, setFirstName] = useState((user?.user_metadata?.first_name as string | undefined) ?? '')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string }>()
  const [busy, setBusy] = useState<'name' | 'password' | 'email' | 'delete' | 'out' | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const [changingEmail, setChangingEmail] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // From Me's "Delete my account" (build 8½): straight to it.
  useEffect(() => {
    if (window.location.hash !== '#delete') return
    const t = setTimeout(() => document.getElementById('delete')?.scrollIntoView?.({ block: 'start' }), 200)
    return () => clearTimeout(t)
  }, [])

  async function saveName(event: FormEvent) {
    event.preventDefault()
    setMessage(undefined)
    const found = onlyErrors({ firstName: checkFirstName(firstName) })
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy('name')
    const { error } = await supabase.auth.updateUser({ data: { first_name: firstName.trim() } })
    setBusy(null)
    setMessage(
      error
        ? { tone: 'error', text: explainAuthError(error).message }
        : { tone: 'info', text: tr('Saved. New trips will use this name for you.') },
    )
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault()
    setMessage(undefined)
    const found = onlyErrors({ password: checkPassword(password, { isNew: true }) })
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy('password')
    if (await isPwned(password)) {
      setBusy(null)
      setErrors({ password: LEAKED_PASSWORD })
      return
    }
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(null)
    if (error) {
      const { field, message: text } = explainAuthError(error)
      if (field) setErrors({ [field]: text })
      else setMessage({ tone: 'error', text })
      return
    }
    setPassword('')
    setMessage({ tone: 'info', text: tr('Your password is changed.') })
  }

  // Supabase sends a link to the new address; the change happens when it's opened.
  async function saveEmail(event: FormEvent) {
    event.preventDefault()
    setMessage(undefined)
    const found = onlyErrors({ email: checkEmail(newEmail) })
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy('email')
    const { error } = await supabase.auth.updateUser(
      { email: newEmail.trim() },
      { emailRedirectTo: `${window.location.origin}/account` },
    )
    setBusy(null)
    if (error) {
      const { field, message: text } = explainAuthError(error)
      if (field) setErrors({ [field]: text })
      else setMessage({ tone: 'error', text })
      return
    }
    setChangingEmail(false)
    setMessage({
      tone: 'info',
      text: tr(
        'We sent a link to {0}. Open it to finish the change; until then, keep signing in with {1}.',
        newEmail.trim(),
        user?.email,
      ),
    })
    setNewEmail('')
  }

  async function deleteAccount() {
    setMessage(undefined)
    setBusy('delete')
    // Tickets and vouchers of the trips that go with the account (Storage doesn't follow on its own).
    if (user?.id) await removeFilesOfMyOwnTrips(user.id).catch(() => {})
    const { error } = await supabase.rpc('delete_my_account')
    if (error) {
      setBusy(null)
      setMessage({ tone: 'error', text: explainAuthError(error).message })
      return
    }
    // The account is gone: sign out on this device too; the session listener sends them home.
    await supabase.auth.signOut()
    navigate('/', { replace: true })
  }

  async function signOut() {
    setBusy('out')
    await supabase.auth.signOut()
  }

  return (
    <div className="screen">
      <header className="screen__top">
        <Link to="/trips" className="round-button" aria-label={tr('Your trips')}>
          ‹
        </Link>
        <h1 className="screen__title">{tr('Your account')}</h1>
      </header>
      <div className="screen__body">
        {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}

        <SketchBox weight="light" className="form__sheet" seed={51}>
          <form onSubmit={saveName} noValidate className="account__form">
            <TextField
              field="firstName"
              label={tr('First name')}
              type="text"
              value={firstName}
              onChange={setFirstName}
              errors={errors}
              autoComplete="given-name"
              hint={tr('You, in every new trip. Your travel partners see it.')}
            />
            <button type="submit" className="button button--quiet" disabled={busy !== null}>
              {busy === 'name' ? tr('Saving…') : tr('Save')}
            </button>
          </form>
          <div className="kv">
            <span>{tr('Email')}</span>
            <b>{user?.email}</b>
          </div>
          {changingEmail ? (
            <form onSubmit={saveEmail} noValidate className="account__form">
              <TextField
                field="email"
                label={tr('New email')}
                type="email"
                value={newEmail}
                onChange={setNewEmail}
                errors={errors}
                autoComplete="email"
                hint={tr('We send a link to the new address; the change happens when you open it.')}
                autoFocus
              />
              <div className="add-item__actions">
                <button type="button" className="button button--quiet" onClick={() => setChangingEmail(false)}>
                  {tr('Cancel')}
                </button>
                <button type="submit" className="button button--primary" disabled={busy !== null}>
                  {busy === 'email' ? tr('Sending…') : tr('Send the link')}
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="link-button account__change" onClick={() => setChangingEmail(true)}>
              {tr('Change my email')}
            </button>
          )}
        </SketchBox>

        <SketchBox weight="light" className="form__sheet" seed={52}>
          <form onSubmit={savePassword} noValidate className="account__form">
            <TextField
              field="password"
              label={tr('New password')}
              type="password"
              value={password}
              onChange={setPassword}
              errors={errors}
              autoComplete="new-password"
              hint={tr('At least {0} characters.', MIN_PASSWORD)}
            />
            <button type="submit" className="button button--quiet" disabled={busy !== null}>
              {busy === 'password' ? tr('Saving…') : tr('Change password')}
            </button>
          </form>
        </SketchBox>

        <button type="button" className="button button--quiet button--wide" onClick={signOut} disabled={busy !== null}>
          {busy === 'out' ? tr('Signing out…') : tr('Sign out')}
        </button>

        <SketchBox weight="light" className="form__sheet account__delete" seed={53}>
          <h2 className="account__title" id="delete">
            {tr('Delete my account')}
          </h2>
          {confirmDelete ? (
            <div className="confirm-delete" role="group" aria-label={tr('Delete my account')}>
              <p>
                <b>{tr('Delete your account for good?')}</b>
              </p>
              <ul>
                <li>{tr('The trips only you are on are deleted.')}</li>
                <li>
                  {tr(
                    'On shared trips, you become a name again: your share and what you paid stay, for the others. A trip you created goes to the next person on it.',
                  )}
                </li>
              </ul>
              <p className="field__hint">{tr('This can’t be undone.')}</p>
              <div className="add-item__actions">
                <button type="button" className="button button--quiet" onClick={() => setConfirmDelete(false)}>
                  {tr('Keep it')}
                </button>
                <button
                  type="button"
                  className="button button--danger"
                  onClick={deleteAccount}
                  disabled={busy !== null}
                >
                  {busy === 'delete' ? tr('Deleting…') : tr('Yes, delete it')}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="button button--quiet account__danger"
              onClick={() => setConfirmDelete(true)}
            >
              {tr('Delete my account…')}
            </button>
          )}
        </SketchBox>
      </div>
    </div>
  )
}
