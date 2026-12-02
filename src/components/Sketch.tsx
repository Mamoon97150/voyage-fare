import type { ReactNode } from 'react'
import { useHandDrawn } from '../lib/useHandDrawn'
import { useNight } from '../lib/useNight'

/**
 * A sheet of the notebook, outlined by hand (look B, "illustrated carnet").
 * The outline is redrawn as a pen sketch at the card's real size, so it never stretches.
 * The same seed always gives the same line: it doesn't wobble from one render to the next.
 *
 * One style, two weights (decided 13 Nov 2026):
 * - strong: moments (welcome, empty pages, forms), with tape;
 * - light: working sheets (places, trip cards) that stack in long lists.
 * dashed: for what isn't a place (the whole-trip sheet).
 */
// Fine coloured pencil (14 Nov 2026): a little sketchier than the old pen, corners that overshoot;
// the grain comes from the #vf-pencil texture (index.html), applied in CSS.
const WEIGHTS = {
  strong: { roughness: 1.8, bowing: 0.9, strokeWidth: 1.35, maxRandomnessOffset: 2.2 },
  light: { roughness: 1.7, bowing: 0.8, strokeWidth: 1, maxRandomnessOffset: 2 },
} as const

export function SketchBox({
  children,
  className = '',
  tape,
  seed = 7,
  weight = 'strong',
  dashed = false,
}: {
  children: ReactNode
  className?: string
  tape?: 'mustard' | 'green'
  seed?: number
  weight?: keyof typeof WEIGHTS
  dashed?: boolean
}) {
  const { box, line } = useHandDrawn<HTMLDivElement>(
    (pen, width, height) => [
      pen.rectangle(2, 2, width - 4, height - 4, {
        seed,
        ...WEIGHTS[weight],
        stroke: 'currentColor',
        strokeLineDash: dashed ? [7, 6] : undefined,
        disableMultiStroke: dashed, // a dashed double line looks like a mistake
      }),
    ],
    [seed, weight, dashed],
  )

  return (
    <div ref={box} className={`sketch-box sketch-box--${weight} ${className}`}>
      <svg ref={line} className="sketch-box__line" aria-hidden="true" />
      {tape && <span className={`tape tape--${tape}`} aria-hidden="true" />}
      {children}
    </div>
  )
}

/** A quick mustard marker stroke under a word. */
export function Underlined({ children }: { children: ReactNode }) {
  return (
    <span className="underlined">
      {children}
      {/* A swipe of crayon (one of the two crayon accents, 14 Nov): two passes, textured in CSS. */}
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
        <path d="M2 6c20-3 45-4 70-3 9 .4 18 1.3 26 2.4" />
        <path className="underlined__second" d="M4 7c22-2 50-3 72-3 8 .3 16 .9 21 1.6" />
      </svg>
    </span>
  )
}

export type Drawing = 'welcome' | 'wide' | 'no-trips' | 'empty-trip' | 'compare-empty' | 'settled'

/** One of the carnet sketches. Decorative: the text next to it says what the page is about. */
export function Sketch({ name, width }: { name: Drawing; width: number }) {
  const night = useNight()
  return (
    <img className="sketch" src={`/illustrations/sketch-${name}${night ? '-night' : ''}.webp`} width={width} alt="" />
  )
}
