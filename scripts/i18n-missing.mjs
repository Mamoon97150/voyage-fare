// What French still lacks, by file. node scripts/i18n-missing.mjs
import { readdirSync } from 'node:fs'
import { fr } from '../src/lang/fr.ts'
import { keysOf } from './i18n-keys.mjs'
const files = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? files(`${d}/${f.name}`) : [`${d}/${f.name}`],
  )
const seen = new Set()
let all = 0
for (const f of files('src').filter((f) => /\.tsx?$/.test(f) && !/test|database\.types|\/lang\//.test(f))) {
  const missing = keysOf(f).filter((k) => {
    const n = !seen.has(k)
    seen.add(k)
    return n && !Object.hasOwn(fr, k)
  })
  if (missing.length) console.log(`## ${f}\n${missing.map((m) => (m !== m.trim() ? JSON.stringify(m) : m)).join('\n')}`)
  all += missing.length
}
console.log(`${all} missing`)
