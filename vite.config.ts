import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { configDefaults } from 'vitest/config'

/** Every file under a folder, as site addresses ("/icons/icon-192.png"). */
function filesIn(dir: string, root = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? filesIn(path, root) : [`/${relative(root, path).split('\\').join('/')}`]
  })
}

/**
 * The service worker (build 7 step 5): `pwa/sw.js` with the list of the build's files and a
 * version, written as /sw.js. Only at build time: the dev server has no service worker.
 */
function serviceWorker(): Plugin {
  return {
    name: 'voyage-fare-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).map((name) => `/${name}`)
      const kept = [...new Set(['/index.html', ...built, ...filesIn('public')])]
        // Fonts: the woff2 files for Latin scripts are enough (other alphabets load when needed).
        .filter((file) => !file.endsWith('.map') && file !== '/sw.js')
        // The trips' pictures (160 files): each one is kept when it's first shown, not all at once.
        .filter((file) => !file.startsWith('/illustrations/trips/'))
        // For search engines and link previews only.
        .filter((file) => !['/og.jpg', '/robots.txt', '/sitemap.xml'].includes(file))
        // The welcome page's big drawing: kept when it's shown.
        .filter((file) => !file.startsWith('/illustrations/sketch-wide'))
        .filter((file) => !/\.woff$|(cyrillic|greek|vietnamese|hebrew|math|symbols)/.test(file))
        .sort()
      const template = readFileSync('pwa/sw.js', 'utf8')
      const version = createHash('sha256')
        .update(template)
        .update(kept.join('\n'))
        .update(
          Object.values(bundle)
            .map((b) => ('code' in b ? b.code : String(b.source)))
            .join('\n'),
        )
        .digest('hex')
        .slice(0, 12)
      const source = template
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace('__FILES__', JSON.stringify(kept, null, 2))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

/**
 * An invitation's and a shared trip's link: the same app, with its own preview words, the same for
 * every link (never the trip's name or a person's), and kept out of search engines. vercel.json
 * serves them for /join/… and /s/….
 */
export const LINK_PAGES = {
  join: {
    title: 'You’re invited on a trip · Tu es invité·e à un voyage',
    words: 'Open the link to join it on Voyage Fare. · Ouvre le lien pour le rejoindre sur Voyage Fare.',
  },
  shared: {
    title: 'A trip shared with you · Un voyage partagé avec toi',
    words: 'Open the link to look at it, no account needed. · Ouvre le lien pour le voir, sans compte.',
  },
}

export function linkPage(html: string, { title, words }: { title: string; words: string }) {
  const set = (page: string, name: string, value: string) =>
    page.replace(
      new RegExp(`(<meta\\s+(?:name|property)="${name}"\\s+content=")[^"]*`),
      (_, start: string) => start + value,
    )
  return set(set(set(html, 'og:title', title), 'og:description', words), 'description', words).replace(
    '<title>',
    '<meta name="robots" content="noindex" />\n    <title>',
  )
}

function linkPages(): Plugin {
  return {
    name: 'voyage-fare-link-pages',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return
      const html = readFileSync(join(dir, 'index.html'), 'utf8')
      for (const [name, words] of Object.entries(LINK_PAGES))
        writeFileSync(join(dir, `${name}.html`), linkPage(html, words))
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker(), linkPages()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    // Each database test starts its own Postgres in memory: one worker per core took 20 GB (28 Nov).
    maxWorkers: 2,
    // The "not a robot" check stays off in tests, even with the key in .env.local.
    // Nor the Supabase settings: GitHub has none, so a test that needs them must fail here too.
    env: {
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
      VITE_SUPABASE_URL: '',
      VITE_POSTHOG_KEY: '',
    },
    // The smoke test talks to the real Supabase project with the demo account: run it on demand.
    exclude: [...configDefaults.exclude, 'tests/smoke/**'],
  },
})
