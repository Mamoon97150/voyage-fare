import { useState } from 'react'
import { deleteItem, type Item } from '../../lib/trips'
import { useSaving } from '../../lib/useSaving'
import { FormMessage } from '../AuthForm'

/** Delete a line (its sheet's More, or its empty section on Compare): it asks once, and says it can't be undone. */
export function DeleteLine({ item, onDeleted }: { item: Item; onDeleted: () => void }) {
  const [asking, setAsking] = useState(false)
  const { busy, run } = useSaving()
  const [error, setError] = useState<string>()
  if (!asking)
    return (
      <button type="button" className="link-button add-item__delete" onClick={() => setAsking(true)}>
        Delete this line
      </button>
    )
  return (
    <div className="confirm-delete" role="group" aria-label="Delete">
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <p className="field__hint">{item.name} goes, with its options and payments. This can’t be undone.</p>
      <div className="add-item__actions">
        <button type="button" className="button button--quiet" disabled={busy} onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button
          type="button"
          className="button button--danger"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await deleteItem(item.id)
              onDeleted()
            }, setError)
          }
        >
          {busy ? 'Deleting…' : `Yes, delete ${item.name}`}
        </button>
      </div>
    </div>
  )
}
