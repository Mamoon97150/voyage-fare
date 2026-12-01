import { tr } from '../lib/i18n'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { AuthSheet, FormMessage, SubmitButton, TextField } from '../components/AuthForm'
import { LinkNotice, LinkShell } from '../components/LinkNotice'
import { SketchBox } from '../components/Sketch'
import { Loading } from '../lib/auth'
import { useAuth } from '../lib/authContext'
import {
  LEAKED_PASSWORD,
  MIN_PASSWORD,
  checkPassword,
  explainAuthError,
  onlyErrors,
  type FieldErrors,
} from '../lib/authForm'
import { isPwned } from '../lib/pwned'
import { supabase } from '../lib/supabase'

/** Reached from the "choose a new password" email: the link signs the person in for this. */
export function ResetPassword() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string>()
  const [busy, setBusy] = useState(false)

  if (session === undefined) return <Loading />

  if (session === null) {
    return (
      <LinkShell>
        <LinkNotice title={tr('This link has expired')} to="/forgot-password" action={tr('Send me a new link')}>
          {tr('Reset links work once, for a short time. Ask for a new one.')}
        </LinkNotice>
      </LinkShell>
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFormError(undefined)
    const found = onlyErrors({ password: checkPassword(password, { isNew: true }) })
    setErrors(found)
    if (Object.keys(found).length) return

    setBusy(true)
    if (await isPwned(password)) {
      setBusy(false)
      setErrors({ password: LEAKED_PASSWORD })
      return
    }
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      const { field, message } = explainAuthError(error)
      if (field) setErrors({ [field]: message })
      else setFormError(message)
      return
    }
    navigate('/trips', { replace: true })
  }

  return (
    <AuthSheet title={tr('Choose a new password')}>
      <form onSubmit={submit} noValidate className="form">
        {formError && <FormMessage tone="error">{formError}</FormMessage>}
        <SketchBox tape="mustard" className="form__sheet">
          <TextField
            field="password"
            label={tr('New password')}
            type="password"
            value={password}
            onChange={setPassword}
            errors={errors}
            autoComplete="new-password"
            hint={tr('At least {0} characters.', MIN_PASSWORD)}
            autoFocus
          />
        </SketchBox>
        <SubmitButton busy={busy} label={tr('Save the new password')} busyLabel={tr('Saving…')} />
      </form>
    </AuthSheet>
  )
}
