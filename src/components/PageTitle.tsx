import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { tr } from '../lib/i18n'
import { pageKind, type PageKind } from '../lib/stats'

const NAMES: Partial<Record<PageKind, string>> = {
  Demo: tr('The sample trip'),
  'Shared trip': tr('A shared trip'),
  Invitation: tr('Your invitation'),
  'Sign up': tr('Create my notebook'),
  'Sign in': tr('Sign in'),
  Privacy: tr('Privacy'),
  'Your trips': tr('Your trips'),
  'New trip': tr('A new trip'),
  Compare: tr('Compare'),
  Budget: tr('Budget'),
  'Who paid': tr('Who paid'),
  Route: tr('The route'),
  'Trip settings': tr('Trip settings'),
  'Bring in': tr('Bring things in'),
  Trip: tr('Trip'),
  Someday: tr('Someday'),
  Me: tr('Me'),
}

/** The tab's name, page by page: "Budget · Voyage Fare" (it was the same everywhere). */
export function PageTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const name = /^\/(forgot|reset)-password/.test(pathname)
      ? tr('Choose a new password')
      : /^\/link-expired/.test(pathname)
        ? tr('This link has expired')
        : pageKind(pathname) === 'Welcome'
          ? tr('A travel notebook for friends and family')
          : (NAMES[pageKind(pathname)] ?? null)
    document.title = name ? `${name} · Voyage Fare` : 'Voyage Fare'
  }, [pathname])
  return null
}
