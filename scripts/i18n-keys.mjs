// The English texts used in tr('…') and plural(…). node scripts/i18n-keys.mjs file…
import { readFileSync } from 'node:fs'
import { parseSync } from 'vite'
export function keysOf(file) {
  const keys = new Set()
  const walk = (n) => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    if (n.type === 'CallExpression' && n.callee.name === 'tr' && n.arguments[0]?.type === 'Literal')
      keys.add(n.arguments[0].value)
    if (n.type === 'CallExpression' && n.callee.name === 'plural' && n.arguments[1]?.type === 'Literal')
      keys.add(n.arguments[1].value)
    for (const k of Object.keys(n)) if (k !== 'parent') walk(n[k])
  }
  walk(parseSync(file, readFileSync(file, 'utf8')).program)
  return [...keys]
}
if (process.argv[1]?.endsWith('i18n-keys.mjs')) {
  const all = new Set(process.argv.slice(2).flatMap(keysOf))
  console.log([...all].join('\n'))
}
