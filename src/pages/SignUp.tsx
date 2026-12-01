import { count } from '../lib/stats'
import { currentLang, tr } from '../lib/i18n'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthSheet, FormMessage, JustLooking, SubmitButton, TextField } from '../components/AuthForm'
import { SketchBox } from '../components/Sketch'
import {
  LEAKED_PASSWORD,
  MIN_PASSWORD,
  checkEmail,
  checkFirstName,
  checkPassword,
  explainAuthError,
  onlyErrors,
  safeNext,
  type FieldErrors,
} from '../lib/authForm'
import { isPwned } from '../lib/pwned'
import { captchaToken, preloadCaptcha } from '../lib/captcha'
import { supabase } from '../lib/supabase'

export function SignUp() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = safeNext(params.get('next'))
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string>()
  useEffect(preloadCaptcha, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFormError(undefined)
    const found = onlyErrors({
      firstName: checkFirstName(firstName),
      email: checkEmail(email),
      password: checkPassword(password, { isNew: true }),
    })
    setErrors(found)
    if (Object.keys(found).length) return

    setBusy(true)
    // Our own leak check (Supabase's is Pro-only): only a piece of the password's hash is sent.
    if (await isPwned(password)) {
      setBusy(false)
      setErrors({ password: LEAKED_PASSWORD })
      return
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        // Used as "you" in the travellers of every new trip.
        data: { first_name: firstName.trim(), lang: currentLang() },
        emailRedirectTo: `${window.location.origin}${next}`,
        captchaToken: await captchaToken(),
      },
    })
    setBusy(false)
    if (error) {
      const { field, message } = explainAuthError(error)
      if (field) setErrors({ [field]: message })
      else setFormError(message)
      return
    }
    // An address that already has an account gets the same answer, without identities.
    if (data.user?.identities?.length) count('account_created')
    // With email confirmation on, there is no session yet: the link in the email signs them in.
    if (data.session) navigate(next, { replace: true })
    else setSentTo(email.trim())
  }

  if (sentTo) return <CheckInbox email={sentTo} next={next} />

  return (
    <AuthSheet
      title={tr('Create your notebook')}
      intro={tr('Plan the trip, and know what it really costs.')}
      drawing="welcome"
    >
      <form onSubmit={submit} noValidate className="form">
        {formError && <FormMessage tone="error">{formError}</FormMessage>}
        <SketchBox tape="mustard" className="form__sheet">
          <TextField
            field="firstName"
            label={tr('Your first name')}
            type="text"
            value={firstName}
            onChange={setFirstName}
            errors={errors}
            autoComplete="given-name"
            hint={tr('Your travel partners will see it.')}
            autoFocus
          />
          <TextField
            field="email"
            label={tr('Email')}
            type="email"
            value={email}
            onChange={setEmail}
            errors={errors}
            autoComplete="email"
          />
          <TextField
            field="password"
            label={tr('Password')}
            type="password"
            value={password}
            onChange={setPassword}
            errors={errors}
            autoComplete="new-password"
            hint={tr('At least {0} characters.', MIN_PASSWORD)}
          />
          <p className="form__privacy">
            {tr(
              'We use your email only to sign you in and send you your links. Your trips are private: only the people you invite see them.',
            )}
          </p>
        </SketchBox>
        <SubmitButton busy={busy} label={tr('Create my notebook')} busyLabel={tr('Creating your notebook…')} />
      </form>
      <p className="auth__switch">
        {tr('Already have an account?')}{' '}
        <Link to={`/sign-in${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>{tr('Sign in')}</Link>
      </p>
      <JustLooking />
    </AuthSheet>
  )
}

function CheckInbox({ email, next }: { email: string; next: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  async function resend() {
    setState('sending')
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}${next}`, captchaToken: await captchaToken() },
    })
    setState(error ? 'error' : 'sent')
  }

  return (
    <AuthSheet
      title={tr('Check your inbox')}
      intro={
        <>
          {tr('We sent a link to')} <strong>{email}</strong>
          {tr('. Open it to confirm your email, and you’re in.')}
        </>
      }
    >
      <SketchBox tape="green" className="form__sheet">
        <p className="field__hint">
          {tr('Nothing after a few minutes? Look in your spam, or')}{' '}
          <button type="button" className="link-button" onClick={resend} disabled={state === 'sending'}>
            {state === 'sending' ? tr('sending…') : tr('send the link again')}
          </button>
          .
        </p>
        {state === 'sent' && <FormMessage tone="info">{tr('A new link is on its way.')}</FormMessage>}
        {state === 'error' && (
          <FormMessage tone="error">{tr('Couldn’t send it. Wait a few minutes, then try again.')}</FormMessage>
        )}
      </SketchBox>
      <p className="auth__switch">
        <Link to="/sign-up" reloadDocument>
          {tr('Use another email')}
        </Link>
      </p>
    </AuthSheet>
  )
}
