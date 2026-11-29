import { useLayoutEffect, useRef, type ReactNode } from 'react'

/**
 * Cards in as many columns as fit, each card whole (29 Nov). CSS columns cut the drawn outlines in
 * Firefox: here it's a grid, and each card takes as many small rows as its height, so the next one
 * goes right under it. Without a layout (tests), a plain list.
 */
const ROW = 4

export function Columns({ className, children }: { className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const place = (card: HTMLElement) => {
      const gap = parseFloat(getComputedStyle(card).marginBottom) || 0
      const rows = `span ${Math.max(1, Math.ceil((card.getBoundingClientRect().height + gap) / ROW))}`
      if (card.style.gridRowEnd !== rows) card.style.gridRowEnd = rows
    }
    const sizes = new ResizeObserver((all) => all.forEach((e) => place(e.target as HTMLElement)))
    const watch = () => {
      for (const card of el.children as Iterable<HTMLElement> & HTMLCollection) {
        sizes.observe(card as HTMLElement)
        place(card as HTMLElement)
      }
    }
    watch()
    const cards = new MutationObserver(watch)
    cards.observe(el, { childList: true })
    return () => {
      sizes.disconnect()
      cards.disconnect()
    }
  }, [])

  return (
    <div ref={box} className={`${className} columns`}>
      {children}
    </div>
  )
}
