// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { LINK_PAGES, linkPage } from '../../vite.config'

const index = readFileSync('index.html', 'utf8')

it.each(Object.entries(LINK_PAGES))('%s: its own preview words, kept out of search engines', (_, page) => {
  // However the lines are broken.
  const html = linkPage(index, page).replace(/\s+/g, ' ')
  expect(html).toContain(`<meta property="og:title" content="${page.title}"`)
  expect(html).toContain(`<meta property="og:description" content="${page.words}"`)
  expect(html).toContain('content="noindex"')
  expect(html).toContain('og:image" content="https://voyagefare.app/og.jpg"')
  // The rest is the same app.
  expect(html).toContain('/src/main.tsx')
})

it('the welcome page has its preview, and may be found', () => {
  expect(index).toMatch(/property="og:title"\s+content="Voyage Fare"/)
  expect(index).not.toContain('noindex')
})
