import { LinkNotice, LinkShell } from '../components/LinkNotice'
import { useAuth } from '../lib/authContext'
import { tr } from '../lib/i18n'

/** An address that isn't one of ours (it used to open the welcome page without a word). */
export function NotFound() {
  const { session } = useAuth()
  return (
    <LinkShell>
      {session ? (
        <LinkNotice title={tr('This page isn’t in the notebook')} to="/trips" action={tr('Back to your trips')}>
          {tr('Check the address, or start again from here.')}
        </LinkNotice>
      ) : (
        <LinkNotice title={tr('This page isn’t in the notebook')}>
          {tr('Check the address, or start again from here.')}
        </LinkNotice>
      )}
    </LinkShell>
  )
}
