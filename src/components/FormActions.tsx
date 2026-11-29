import { tr } from '../lib/i18n'
import { useState } from 'react'
import { explainAuthError } from '../lib/authForm'
import { FormMessage } from './AuthForm'

/**
 * Cancel and save, and on an existing thing a delete that asks once ("Yes, delete Casa Lola").
 * The delete can't be undone, so it says what goes with it.
 */
export function FormActions({
  busy,
  submitLabel,
  onCancel,
  onDelete,
  deleteName,
  deleteNote,
  deleteMore,
}: {
  busy: boolean
  submitLabel: string
  onCancel: () => void
  onDelete?: () => Promise<void>
  deleteName?: string
  deleteNote?: string
  /** A second thing that can go instead ("Delete the whole line"): the person chooses, never the app. */
  deleteMore?: { label: string; onDelete: () => Promise<void> }
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string>()

  async function remove(action = onDelete) {
    if (!action) return
    setDeleting(true)
    setError(undefined)
    try {
      await action()
    } catch (e) {
      setDeleting(false)
      setError(explainAuthError(e as { message?: string }).message)
    }
  }

  if (confirming) {
    return (
      <div className="confirm-delete" role="group" aria-label={tr('Delete')}>
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <p className="field__hint">{deleteNote ?? tr('This can’t be undone.')}</p>
        <div className={`add-item__actions${deleteMore ? ' add-item__actions--stack' : ''}`}>
          <button
            type="button"
            className="button button--quiet"
            onClick={() => setConfirming(false)}
            disabled={deleting}
          >
            {tr('Keep it')}
          </button>
          <button
            type="button"
            className="button button--danger"
            onClick={() => void remove()}
            disabled={deleting}
            aria-busy={deleting || undefined}
          >
            {deleting
              ? tr('Deleting…')
              : deleteMore
                ? tr('Delete only the option')
                : tr('Yes, delete {0}', deleteName ?? 'it')}
          </button>
          {deleteMore && (
            <button
              type="button"
              className="button button--danger"
              onClick={() => void remove(deleteMore.onDelete)}
              disabled={deleting}
            >
              {deleteMore.label}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="add-item__actions">
      {onDelete && (
        <button
          type="button"
          className="link-button add-item__delete"
          onClick={() => setConfirming(true)}
          disabled={busy}
        >
          {tr('Delete')}
        </button>
      )}
      <button type="button" className="button button--quiet" onClick={onCancel} disabled={busy}>
        {tr('Cancel')}
      </button>
      <button type="submit" className="button button--primary" disabled={busy} aria-busy={busy || undefined}>
        {busy ? tr('Saving…') : submitLabel}
      </button>
    </div>
  )
}
