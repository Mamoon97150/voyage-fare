// Wraps the texts people read in tr('…') (29 Nov). Run on files not wrapped yet; texts already in tr() are left.
// node scripts/i18n-wrap.mjs [--dry] file…
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative } from 'node:path'
import { parseSync } from 'vite'

// --more: also the plain strings the first pass skips (arguments, short lists, defaults). Read the dry run first.
const more = process.argv.includes('--more')
const dry = process.argv.includes('--dry')
const ATTRS =
  /^(label|placeholder|aria-label|title|hint|note|sub|subtitle|submitLabel|deleteName|deleteNote|looking|mineLabel|nameLabel|alt|empty|text|error)$/
const SETTERS = /^set\w*(Error|Errors|FormError|Note|Message)$/
const hasWord = (s) => /\p{L}{2,}/u.test(s)
const technical = (s) =>
  /^(https?:|\/|#|--|\.|[a-z0-9_-]+$)/.test(s.trim()) ||
  /^[A-Z]{3}$/.test(s.trim()) ||
  /[{}<>]|=>|^\w+:\w+$|--\w/.test(s)
const reads = (s) => hasWord(s) && !technical(s)
const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`
const jsxValue = (raw) => {
  const lines = raw.split('\n')
  return lines
    .map((l, i) => {
      let x = l.replace(/\t/g, ' ')
      if (i > 0) x = x.trimStart()
      if (i < lines.length - 1) x = x.trimEnd()
      return x
    })
    .filter(Boolean)
    .join(' ')
}
let total = 0
for (const file of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const src = readFileSync(file, 'utf8')
  const isLib = file.endsWith('.ts')
  const { program } = parseSync(file, src)
  const edits = []
  const tpl = (n) => {
    let text = '',
      args = []
    n.quasis.forEach((e, i) => {
      text += e.value.cooked
      if (i < n.expressions.length) {
        text += `{${i}}`
        args.push(src.slice(n.expressions[i].start, n.expressions[i].end))
      }
    })
    return { text, args }
  }
  const visit = (n, ctx) => {
    if (!n || typeof n.type !== 'string') return
    if (n.type === 'ImportDeclaration' || (n.type.startsWith('TS') && !/Expression|Assertion/.test(n.type))) return
    if (n.type === 'CallExpression' && n.callee.name === 'tr') return
    if (n.type === 'JSXElement' && n.openingElement.attributes.some((a) => a.name?.name === 'translate')) return
    if (n.type === 'JSXText') {
      const raw = src.slice(n.start, n.end),
        v = jsxValue(raw)
      if (/&\w+;/.test(raw) || !hasWord(v)) return
      const core = v.trim(),
        a = v.startsWith(' ') ? "{' '}" : '',
        b = v.endsWith(' ') ? "{' '}" : ''
      edits.push([n.start, n.end, `${a}{tr(${q(core)})}${b}`])
      return
    }
    if (n.type === 'JSXAttribute') {
      const name = n.name.name
      if (!ATTRS.test(name)) {
        if (n.value?.type === 'JSXExpressionContainer')
          visit(n.value, {
            ...ctx,
            on: /^on[A-Z]/.test(name)
              ? 'code'
              : name === 'className' || name === 'key' || name === 'to' || name === 'style'
                ? 'off'
                : 'attr',
          })
        return
      }
      if (n.value?.type === 'Literal') {
        if (reads(n.value.value) || /^[A-Z]\p{L}+$/u.test(n.value.value))
          edits.push([n.value.start, n.value.end, `{tr(${q(n.value.value)})}`])
        return
      }
      visit(n.value, { ...ctx, on: 'text' })
      return
    }
    if (
      n.type === 'JSXExpressionContainer' &&
      ctx.on !== 'text' &&
      ctx.on !== 'attr' &&
      ctx.on !== 'off' &&
      ctx.on !== 'code'
    )
      return each(n, { ...ctx, on: 'text' })
    if (n.type === 'JSXElement' || n.type === 'JSXFragment') return each(n, { ...ctx, on: 'jsx' })
    if (n.type === 'CallExpression') {
      visit(n.callee, { ...ctx, on: 'code' })
      const set = SETTERS.test(n.callee.name ?? '')
      const err = n.callee.name === 'Error'
      for (const a of n.arguments)
        visit(a, {
          ...ctx,
          on:
            set || err
              ? 'text'
              : ctx.on === 'text' && /^(plural|filter|join|map)$/.test(n.callee.property?.name ?? '')
                ? ctx.on
                : 'code',
        })
      return
    }
    if (n.type === 'NewExpression') {
      for (const a of n.arguments) visit(a, { ...ctx, on: n.callee.name === 'Error' ? 'text' : 'off' })
      return
    }
    if (n.type === 'BinaryExpression') {
      if (n.operator === '+') return each(n, ctx)
      return each(n, { ...ctx, on: 'off' })
    }
    if (n.type === 'ConditionalExpression') {
      visit(n.test, { ...ctx, on: 'code' })
      visit(n.consequent, ctx)
      visit(n.alternate, ctx)
      return
    }
    if (n.type === 'LogicalExpression') {
      visit(n.left, n.operator === '&&' ? { ...ctx, on: 'code' } : ctx)
      visit(n.right, ctx)
      return
    }
    if (n.type === 'AssignmentExpression') {
      visit(n.right, {
        ...ctx,
        on: n.left.type === 'MemberExpression' && n.left.object.name === 'found' ? 'text' : ctx.on,
      })
      return
    }
    if (n.type === 'Property') {
      if (n.computed) visit(n.key, { ...ctx, on: 'code' })
      const k = n.key.name ?? n.key.value
      visit(n.value, {
        ...ctx,
        on: /^(label|text|sub|message|title|note|hint|name|price|form|field|add|none|suggestion|word|empty)$/.test(
          k ?? '',
        )
          ? n.value.type === 'Literal' && /^(kind|key|id|field)$/.test(k)
            ? 'off'
            : 'text'
          : /^(className|key|kind|to|id|status|type|mode|icon)$/.test(k ?? '')
            ? 'off'
            : ctx.on,
      })
      return
    }
    if (n.type === 'SwitchCase') {
      for (const c of n.consequent) visit(c, ctx)
      return
    }
    if (n.type === 'ReturnStatement') return visit(n.argument, isLib ? { ...ctx, on: 'text' } : ctx)
    if (n.type === 'ArrowFunctionExpression' || /Function/.test(n.type)) {
      visit(n.body, n.body.type === 'BlockStatement' ? { ...ctx, on: 'code' } : isLib ? { ...ctx, on: 'text' } : ctx)
      return
    }
    if (n.type === 'MemberExpression') {
      visit(n.object, ctx)
      if (n.computed) visit(n.property, { ...ctx, on: 'off' })
      return
    }
    if (n.type === 'TaggedTemplateExpression') return
    if (n.type === 'Literal' && typeof n.value === 'string') {
      const ok =
        ctx.on === 'text'
          ? reads(n.value) || /^[A-Z]\p{L}+$/u.test(n.value)
          : (ctx.on === 'attr' || ctx.on === 'code') &&
            (/^\p{Lu}.* .*[.!?…]$/u.test(n.value) ||
              (more && /^(\p{Lu}\p{Ll}+|.*\p{L}.* .*\p{L}.*)$/u.test(n.value) && reads(n.value + ' x')))
      if (ok) edits.push([n.start, n.end, `tr(${q(n.value)})`])
      return
    }
    if (n.type === 'TemplateLiteral') {
      const { text, args } = tpl(n)
      const bare = text.replace(/\{\d+\}/g, ' ')
      const ok =
        ctx.on === 'text'
          ? hasWord(bare) && !/^[a-z0-9_-]+-\{|--|^\/|^https?:|^#|^\{0\}\/|&\w+=/.test(text)
          : (ctx.on === 'attr' || ctx.on === 'code') && /^\p{Lu}.* .*[.!?…]$/u.test(bare.trim())
      if (
        ok &&
        !n.expressions.some((e) => /Template|Conditional/.test(e.type) && /['`]/.test(src.slice(e.start, e.end)))
      )
        edits.push([n.start, n.end, `tr(${q(text)}${args.length ? ', ' + args.join(', ') : ''})`])
      else n.expressions.forEach((e) => visit(e, ctx))
      return
    }
    each(n, ctx)
  }
  const each = (n, ctx) => {
    for (const k of Object.keys(n)) {
      if (k === 'parent') continue
      const v = n[k]
      if (Array.isArray(v)) v.forEach((x) => x && visit(x, ctx))
      else if (v && typeof v.type === 'string') visit(v, ctx)
    }
  }
  each(program, { on: 'code' })
  if (!edits.length) continue
  total += edits.length
  if (dry) {
    for (const [s, , to] of edits) console.log(`${file}:${src.slice(0, s).split('\n').length} ${to.slice(0, 130)}`)
    continue
  }
  let out = src
  for (const [s, e, to] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + to + out.slice(e)
  if (!/import \{[^}]*\btr\b[^}]*\} from '.*\/i18n'/.test(out)) {
    let rel = relative(dirname(file), 'src/lib/i18n')
    if (!rel.startsWith('.')) rel = './' + rel
    const first = out.search(/^import /m)
    out =
      first >= 0
        ? out.slice(0, first) + `import { tr } from '${rel}'\n` + out.slice(first)
        : `import { tr } from '${rel}'\n` + out
  }
  writeFileSync(file, out)
}
console.error(total, 'texts')
