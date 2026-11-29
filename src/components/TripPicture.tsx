import { useNight } from '../lib/useNight'

/** A trip's picture. Decorative (the name is next to it); loaded only when it comes into view. */
export function TripPicture({ name, small = false }: { name: string; small?: boolean }) {
  const night = useNight()
  return (
    <img
      className={`sketch trip-picture${small ? ' trip-picture--small' : ''}`}
      src={`/illustrations/trips/${name}-${night ? 'night' : 'day'}${small ? '-s' : ''}.webp`}
      width={small ? 240 : 640}
      height={small ? 177 : 472}
      loading="lazy"
      decoding="async"
      alt=""
    />
  )
}
