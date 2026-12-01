import { tr } from '../lib/i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthSheet, FormMessage, JustLooking, ResendLink, SubmitButton, TextField } from '../components/AuthForm'
import { SketchBox } from '../components/Sketch'
import { checkEmail, checkPassword, explainAuthError, onlyErrors, safeNext, type FieldErrors } from '../lib/authForm'
import { captchaToken, preloadCaptcha } from '../lib/captcha'
import { supabase } from '../lib/supabase'

export function SignIn() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState(false)
  useEffect(preloadCaptcha, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFormError(undefined)
    setUnconfirmed(false)
    const found = onlyErrors({
      email: checkEmail(email),
      password: checkPassword(password, { isNew: false }),
    })
    setErrors(found)
    if (Object.keys(found).length) return

    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
      options: { captchaToken: await captchaToken() },
    })
    setBusy(false)
    if (error) {
      const { field, message, unconfirmed } = explainAuthError(error)
      if (field) setErrors({ [field]: message })
      else setFormError(message)
      setUnconfirmed(Boolean(unconfirmed))
      return
    }
    navigate(next, { replace: true })
  }

  return (
    <AuthSheet title={tr('Sign in')} intro={tr('Welcome back. Your trips are where you left them.')} drawing="welcome">
      <form onSubmit={submit} noValidate className="form">
        {params.get('reset') === 'done' && (
          <FormMessage tone="info">{tr('Your password is changed. Sign in with the new one.')}</FormMessage>
        )}
        {formError && (
          <FormMessage tone="error">
            {formError}
            {unconfirmed && (
              <>
                {' '}
                <ResendLink email={email} kind="signup" next={next} />
              </>
            )}
          </FormMessage>
        )}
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
          <TextField
            field="password"
            label={tr('Password')}
            type="password"
            value={password}
            onChange={setPassword}
            errors={errors}
            autoComplete="current-password"
          />
          <p className="form__aside">
            <Link to="/forgot-password">{tr('Forgot your password?')}</Link>
          </p>
        </SketchBox>
        <SubmitButton busy={busy} label={tr('Sign in')} busyLabel={tr('Signing in…')} />
      </form>
      <p className="auth__switch">
        {tr('New here?')}{' '}
        <Link to={`/sign-up${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>
          {tr('Create my notebook')}
        </Link>
      </p>
      <JustLooking />
    </AuthSheet>
  )
}
