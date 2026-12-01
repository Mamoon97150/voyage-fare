import { useState } from 'react'
import { browserSaysNo, setStatsChoice, statsChoice } from '../lib/stats'
import { tr } from '../lib/i18n'

/** On the Privacy page, for everyone (account or not): count my visits, or don't. */
export function StatsChoice() {
  const [on, setOn] = useState(statsChoice)
  const [failed, setFailed] = useState(false)
  if (browserSaysNo())
    return <p className="field__hint">{tr('Your browser asks not to be counted, so your visits aren’t.')}</p>
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className="copy-ai__switch"
        onClick={() => {
          const kept = setStatsChoice(!on)
          setFailed(!kept)
          if (kept) setOn(!on)
        }}
      >
        <span>
          {tr('Count my visits')}
          <small>{tr('anonymous, on this device')}</small>
        </span>
        <span className={`toggle-pill${on ? ' toggle-pill--on' : ''}`} aria-hidden="true" />
      </button>
      {failed && <p role="status">{tr('This browser doesn’t let us remember your choice.')}</p>}
    </>
  )
}
