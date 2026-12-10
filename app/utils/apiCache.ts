const CACHE_MS = 60_000
const MAX_ENTRIES = 200

/** Paths that must always be live (polling badges, session, auth). */
const NO_CACHE = [
  /notifications/,
  /reminders/,
  /\/auth\//,
  /\/login/,
  /\/logout/,
  /\/me$/,
  /\/user$/,
  /global-search/,
]

interface Entry { at: number, data: unknown }

const store = new Map<string, Entry>()
const inflight = new Map<string, Promise<unknown>>()
let generation = 0

export const clearApiCache = () => {
  store.clear()
  inflight.clear()
  generation++
}

const copy = <T>(v: T): T => {
  if (v === null || typeof v !== 'object') return v
  try { return structuredClone(v) } catch { return v }
}

const sortObj = (o: unknown): unknown => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o
  return Object.keys(o as Record<string, unknown>).sort()
    .reduce((acc, k) => ({ ...acc, [k]: (o as Record<string, unknown>)[k] }), {} as Record<string, unknown>)
}

type AnyFetch = (url: string, opts?: Record<string, any>) => Promise<any>

/**
 * Wrap the app's $api:  provide: { api: withApiCache(api, () => token) }
 * `scope` returns who is signed in (the token); when it changes the cache is cleared.
 */
export const withApiCache = <F extends AnyFetch>(fetcher: F, scope?: () => string | null | undefined): F => {
  let lastScope: string | null | undefined

  const wrapped = async (url: string, opts: Record<string, any> = {}) => {
    const { cache, ...rest } = opts
    const method = String(rest.method || 'GET').toUpperCase()

    if (import.meta.client && scope) {
      const now = scope() ?? null
      if (now !== lastScope) {
        clearApiCache()
        lastScope = now
      }
    }

    // Saves: run, then forget everything cached.
    if (method !== 'GET') {
      try {
        return await fetcher(url, rest)
      } finally {
        clearApiCache()
      }
    }

    const skip = !import.meta.client
      || cache === false
      || (rest.responseType && rest.responseType !== 'json')
      || NO_CACHE.some(re => re.test(url))
    if (skip) return fetcher(url, rest)

    const key = `${url}?${JSON.stringify(sortObj(rest.query ?? rest.params ?? {}))}`

    const hit = store.get(key)
    if (hit && Date.now() - hit.at < CACHE_MS) return copy(hit.data)

    const running = inflight.get(key)
    if (running) return copy(await running)

    const gen = generation
    const p = fetcher(url, rest)
    inflight.set(key, p)
    try {
      const data = await p
      if (gen === generation) {
        store.set(key, { at: Date.now(), data })
        if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string)
      }
      return copy(data)
    } finally {
      if (inflight.get(key) === p) inflight.delete(key)
    }
  }
  return wrapped as unknown as F
}