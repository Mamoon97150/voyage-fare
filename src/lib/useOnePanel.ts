import { useEffect, useRef } from 'react'
import { useWide } from './useWide'

/*
 * On a computer a line, a form or a booking opens in the panel on the right: one at a time, opening
 * one closes the one before (29 Nov: "Add to Bogotá" lay on top of a booking that stayed open).
 * On a phone they open in the page, where they are: nothing to close.
 */
let current: { close: () => void } | null = null

/** open: what's open here (false or null: nothing). Another value is another panel. */
export function useOnePanel(open: string | boolean | null, close: () => void) {
  const wide = useWide()
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  })
  useEffect(() => {
    if (!open || !wide) return
    const mine = { close: () => latest.current() }
    const before = current
    current = mine
    before?.close()
    return () => {
      if (current === mine) current = null
    }
  }, [open, wide])
}
