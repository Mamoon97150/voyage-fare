import { ICONS, type IconName } from '../lib/icons'

/** A drawn icon. Decorative: the word next to it (or the button's label) says what it is. */
export function Icon({ name, size = 22, plain = false }: { name: IconName; size?: number; plain?: boolean }) {
  const [wash, lines] = ICONS[name]
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {!plain && (
        <path
          className="icon__wash"
          style={{ fill: `var(--cat-${wash})` }}
          d="M6.5 11c1.500-4.500 7-5.400 10.500-3.600s5.200 5.200 3.600 8.800-5.200 5.200-8.800 4.400-6.800-5.200-5.300-9.600z"
        />
      )}
      <path d={lines} />
    </svg>
  )
}
