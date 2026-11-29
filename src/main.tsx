// First: read an email link's error before the Supabase client clears it from the address.
import './lib/linkAtStart'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { startLanguage } from './lib/i18n'
import { registerServiceWorker } from './lib/pwa'
import { applyTheme, watchSystemTheme } from './lib/theme'

registerServiceWorker()
applyTheme()
watchSystemTheme()

// The language first: texts are read as the app's files load.
void startLanguage()
  .then(() => import('./App.tsx'))
  .then(({ default: App }) =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
