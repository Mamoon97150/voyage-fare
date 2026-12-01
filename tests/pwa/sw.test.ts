import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'

// The real service worker, with a stand-in for what a browser gives it.
function worker(fetch: () => Promise<Response>) {
  const kept = new Map<string, Response>()
  const cache = {
    match: async (k: string) => kept.get(k)?.clone(),
    put: async (k: string, r: Response) => void kept.set(k, r),
  }
  const on: Record<string, (e: unknown) => void> = {}
  const postMessage = vi.fn()
  const self = {
    addEventListener: (n: string, f: (e: unknown) => void) => (on[n] = f),
    location: { origin: 'https://voyagefare.app' },
    clients: { get: async (id: string) => (id === 'page' ? { postMessage } : undefined) },
  }
  const source = readFileSync('pwa/sw.js', 'utf8').replace('__FILES__', '[]')
  new Function('self', 'caches', 'fetch', source)(self, { open: async () => cache }, fetch)
  const ask = async (clientId = 'page') => {
    let answer: Promise<Response> | undefined
    on.fetch({
      request: new Request('https://x.supabase.co/rest/v1/trips'),
      clientId,
      respondWith: (r: Promise<Response>) => (answer = r),
    })
    return (await answer!).text()
  }
  return { ask, postMessage }
}

it('answers with what it kept when there’s no signal, and tells the page so', async () => {
  let up = true
  const { ask, postMessage } = worker(async () => {
    if (!up) throw new TypeError('no signal')
    return new Response('trips')
  })
  expect(await ask()).toBe('trips')
  expect(postMessage).not.toHaveBeenCalled()
  up = false
  expect(await ask()).toBe('trips')
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'from-kept' })
  await expect(ask('a page that’s gone')).resolves.toBeDefined()
})

it('nothing kept: the failure stays a failure', async () => {
  const { ask, postMessage } = worker(async () => {
    throw new TypeError('no signal')
  })
  await expect(ask()).rejects.toThrow('no signal')
  expect(postMessage).not.toHaveBeenCalled()
})
