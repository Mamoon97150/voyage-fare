import { tr } from '../lib/i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AuthSheet, FormMessage, SubmitButton, TextField } from '../components/AuthForm'
import { SketchBox } from '../components/Sketch'
import { checkEmail, explainAuthError, onlyErrors, type FieldErrors } from '../lib/authForm'
import { captchaToken, preloadCaptcha } from '../lib/captcha'
import { supabase } from '../lib/supabase'

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string>()
  useEffect(preloadCaptcha, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFormError(undefined)
    const found = onlyErrors({ email: checkEmail(email) })
    setErrors(found)
    if (Object.keys(found).length) return

    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
      captchaToken: await captchaToken(),
    })
    setBusy(false)
    if (error) {
      const { field, message } = explainAuthError(error)
      if (field) setErrors({ [field]: message })
      else setFormError(message)
      return
    }
    setSentTo(email.trim())
  }

  if (sentTo) {
    return (
      <AuthSheet
        title={tr('Check your inbox')}
        // Same answer whether the account exists or not: nobody can test which emails are signed up.
        intro={
          <>
            {tr('If an account exists for')} <strong>{sentTo}</strong>
            {tr(', we sent it a link to choose a new password.')}
          </>
        }
      >
        <p className="auth__switch">
          <Link to="/sign-in">{tr('Back to sign in')}</Link>
        </p>
      </AuthSheet>
    )
  }

  return (
    <AuthSheet
      title={tr('Forgot your password?')}
      intro={tr('Enter your email and we’ll send you a link to choose a new one.')}
    >
      <form onSubmit={submit} noValidate className="form">
        {formError && <FormMessage tone="error">{formError}</FormMessage>}
        <SketchBox tape="mustard" className="form__sheet">
          <TextField
            field="email"
            label={tr('Email')}
            type="email"
            value={email}
            onChange={setEmail}
            errors={errors}
            autoComplete="email"
            autoFocus
          />
        </SketchBox>
        <SubmitButton busy={busy} label={tr('Send the link')} busyLabel={tr('Sending…')} />
      </form>
      <p className="auth__switch">
        <Link to="/sign-in">{tr('Back to sign in')}</Link>
      </p>
    </AuthSheet>
  )
}
