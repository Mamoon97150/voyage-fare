import { useSyncExternalStore } from 'react'

const isNight = () => document.documentElement.dataset.theme === 'dark'
const watch = (changed: () => void) => {
  window.addEventListener('vf-theme', changed)
  return () => window.removeEventListener('vf-theme', changed)
}

/** The look shown now: drawings have a day and a night version. */
export const useNight = () => useSyncExternalStore(watch, isNight, () => false)
