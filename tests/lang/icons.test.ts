// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// The icons are drawn (29 Nov): no emoji or picture character in what people read, they change from
// one phone to the next. Comments may keep theirs.
it('no emoji in the app', () => {
  const found = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
    .flatMap((f) =>
      readFileSync(join('src', f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
        .split('\n')
        .filter((l) => /[\u{1F300}-\u{1FAFF}✈✦✧◍⊶☂▣✎⚙✉⌖⧉⛴⬆◎]/u.test(l))
        .map((l) => `${f}: ${l.trim()}`),
    )
  expect(found).toEqual([])
})
