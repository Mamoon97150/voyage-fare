import { locale, tr } from '../lib/i18n'
import { AiError } from '../lib/aiError'
import { FormMessage } from './AuthForm'
import { Icon } from './Icon'

/*
 * Bits shared by the AI reading screens (build 8 step 5a, mockup ai-reading-v5): where the text goes,
 * the pencil while it reads, and the limits said plainly.
 */

export function WhereItGoes({ short = false }: { short?: boolean }) {
  return short ? (
    <p className="ai-who">
      {tr('Sent to')} <b>{tr('Claude')}</b> {tr('(Anthropic) to be read. We don’t keep it.')}
    </p>
  ) : (
    <p className="ai-who">
      {tr('Your text is sent to')} <b>{tr('Claude')}</b>{' '}
      {tr('(Anthropic) to be read. We don’t keep it, and it isn’t used to train their AI.')}
    </p>
  )
}

export function Reading() {
  return (
    <div className="ai-reading" role="status">
      <span className="ai-reading__pencil" aria-hidden="true">
        <Icon name="pencil" size={24} />
      </span>
      <span className="ai-reading__line" aria-hidden="true" />
      <p className="hand">{tr('reading your text…')}</p>
    </div>
  )
}

const dayMonth = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Why it didn't read, in the app's words. */
export function AiProblem({ error }: { error: unknown }) {
  if (error instanceof AiError && error.code === 'paused')
    return (
      <FormMessage tone="info">
        <b>{tr('AI reading is paused this month.')}</b> {tr('It’s free, so it has a small monthly limit for everyone.')}
        {error.resumes ? tr(' It’s back on {0}.', dayMonth.format(new Date(`${error.resumes}T00:00:00Z`))) : ''}
      </FormMessage>
    )
  const message = error instanceof Error ? error.message : tr('Something went wrong.')
  return <FormMessage tone="error">{message}</FormMessage>
}
