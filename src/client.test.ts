import { describe, expect, it } from 'vitest'
import { createClient, UsAddressApiError } from './client.js'
import type { Suggestion } from './types.js'

const SUGGESTION: Suggestion = {
  formatted: '393 West Forest Oaks Drive, Sanford, NC 27330',
  components: {
    street_number: '393',
    street_name: 'West Forest Oaks Drive',
    city: 'Sanford',
    state: 'NC',
    zip: '27330',
    unit: null,
    line1: '393 West Forest Oaks Drive',
    line2: null,
  },
  confidence: 0.94,
  lat: 35.4,
  lon: -79.1,
}

interface Seen {
  url: string
  init: RequestInit
}

function fakeFetch(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const seen: Seen[] = []
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen.push({ url, init })
    return new Response(
      typeof body === 'string' ? body : JSON.stringify(body),
      { status, headers: { 'content-type': 'application/json', ...headers } },
    )
  }) as unknown as typeof fetch
  return { seen, fetchImpl }
}

const meta = { request_id: 'r1', latency_ms: 3, tier: 'tier0' as const }

describe('createClient', () => {
  it('autocomplete: POST JSON to /address/autocomplete, no auth header without a key', async () => {
    const { seen, fetchImpl } = fakeFetch(200, {
      ok: true,
      service: 'address',
      data: { suggestions: [SUGGESTION] },
      meta,
    })
    const client = createClient({ fetch: fetchImpl })
    const res = await client.autocomplete('393 west forest oa', {
      limit: 3,
      near: { lat: 35, lon: -79 },
    })
    expect(res.suggestions).toEqual([SUGGESTION])
    expect(res.meta.tier).toBe('tier0')
    expect(seen[0]!.url).toBe('https://api.usaddress.dev/address/autocomplete')
    expect(seen[0]!.init.method).toBe('POST')
    expect(JSON.parse(String(seen[0]!.init.body))).toEqual({
      input: '393 west forest oa',
      limit: 3,
      near: { lat: 35, lon: -79 },
    })
    const h = seen[0]!.init.headers as Record<string, string>
    expect(h.authorization).toBeUndefined()
    expect(h['content-type']).toBe('application/json')
  })

  it('autocomplete: zip / city / state go beside input, trimmed; blanks are left out', async () => {
    const { seen, fetchImpl } = fakeFetch(200, {
      ok: true,
      service: 'address',
      data: { suggestions: [] },
      meta,
    })
    const client = createClient({ fetch: fetchImpl })
    await client.autocomplete('12 qz', {
      zip: ' 00501 ',
      city: '',
      state: 'NC',
    })
    expect(JSON.parse(String(seen[0]!.init.body))).toEqual({
      input: '12 qz',
      zip: '00501',
      state: 'NC',
    })
  })

  it('validate: a string goes as address, an object as components; the key rides as Bearer', async () => {
    const { seen, fetchImpl } = fakeFetch(200, {
      ok: true,
      service: 'address',
      data: { ...SUGGESTION, confidence: undefined, match: 'exact' },
      meta,
    })
    const client = createClient({
      fetch: fetchImpl,
      apiKey: 'tk_test_placeholder',
      baseUrl: 'http://localhost:8787/',
    })
    const a = await client.validate('393 W Forest Oaks Dr, Sanford, NC')
    expect(a.result.match).toBe('exact')
    await client.validate({ line1: '393 W Forest Oaks Dr', zip: '27330' })
    expect(seen[0]!.url).toBe('http://localhost:8787/address/validate')
    expect(JSON.parse(String(seen[0]!.init.body))).toEqual({
      address: '393 W Forest Oaks Dr, Sanford, NC',
    })
    expect(JSON.parse(String(seen[1]!.init.body))).toEqual({
      components: { line1: '393 W Forest Oaks Dr', zip: '27330' },
    })
    expect(
      (seen[0]!.init.headers as Record<string, string>).authorization,
    ).toBe('Bearer tk_test_placeholder')
  })

  it('register: never sends the key, returns apiKey', async () => {
    const { seen, fetchImpl } = fakeFetch(201, {
      ok: true,
      service: 'address',
      data: { api_key: 'tk_test_new', tier: 'tier1' },
      meta,
    })
    const client = createClient({ fetch: fetchImpl, apiKey: 'tk_test_old' })
    const r = await client.register('dev@example.com', {
      acceptTerms: true,
    })
    expect(JSON.parse(String(seen[0]!.init.body))).toEqual({
      email: 'dev@example.com',
      accept_terms: true,
    })
    expect(r).toMatchObject({ apiKey: 'tk_test_new', tier: 'tier1' })
    expect(
      (seen[0]!.init.headers as Record<string, string>).authorization,
    ).toBeUndefined()
  })

  it('a 402 throws UsAddressApiError carrying the upgrade links', async () => {
    const { fetchImpl } = fakeFetch(402, {
      ok: false,
      service: 'address',
      data: {
        code: 'QUOTA_EXHAUSTED',
        reason: 'tier0_daily_cap_reached',
        links: { register: 'https://api.usaddress.dev/register' },
      },
      meta: { ...meta, request_id: 'r402' },
    })
    const client = createClient({ fetch: fetchImpl })
    const e = await client.autocomplete('x').catch((x: unknown) => x)
    expect(e).toBeInstanceOf(UsAddressApiError)
    const err = e as UsAddressApiError
    expect(err.status).toBe(402)
    expect(err.code).toBe('QUOTA_EXHAUSTED')
    expect(err.reason).toBe('tier0_daily_cap_reached')
    expect(err.links).toEqual({
      register: 'https://api.usaddress.dev/register',
    })
    expect(err.requestId).toBe('r402')
  })

  it('a 429 reports retryAfterMs from meta, else from Retry-After', async () => {
    const a = fakeFetch(429, {
      ok: false,
      service: 'address',
      data: { code: 'RATE_LIMITED' },
      meta: { ...meta, retry_after_ms: 2500 },
    })
    const ea = (await createClient({ fetch: a.fetchImpl })
      .autocomplete('abc')
      .catch((x: unknown) => x)) as UsAddressApiError
    expect(ea.retryAfterMs).toBe(2500)
    const b = fakeFetch(
      429,
      { ok: false, service: 'address', data: { code: 'RATE_LIMITED' }, meta },
      { 'retry-after': '3' },
    )
    const eb = (await createClient({ fetch: b.fetchImpl })
      .autocomplete('abc')
      .catch((x: unknown) => x)) as UsAddressApiError
    expect(eb.retryAfterMs).toBe(3000)
  })

  it('a 400 carries the field errors', async () => {
    const { fetchImpl } = fakeFetch(400, {
      ok: false,
      service: 'address',
      data: { code: 'VALIDATION_ERROR', errors: [{ field: 'input' }] },
      meta,
    })
    const e = (await createClient({ fetch: fetchImpl })
      .autocomplete('')
      .catch((x: unknown) => x)) as UsAddressApiError
    expect(e.code).toBe('VALIDATION_ERROR')
    expect(e.errors).toEqual([{ field: 'input' }])
  })

  it('a body that is not the envelope is BAD_RESPONSE', async () => {
    const html = fakeFetch(502, '<html>bad gateway</html>')
    const e1 = (await createClient({ fetch: html.fetchImpl })
      .autocomplete('abc')
      .catch((x: unknown) => x)) as UsAddressApiError
    expect([e1.code, e1.status]).toEqual(['BAD_RESPONSE', 502])
    const odd = fakeFetch(200, { hello: 1 })
    const e2 = (await createClient({ fetch: odd.fetchImpl })
      .autocomplete('abc')
      .catch((x: unknown) => x)) as UsAddressApiError
    expect(e2.code).toBe('BAD_RESPONSE')
  })

  it('a network failure is NETWORK_ERROR; a slow answer is TIMEOUT', async () => {
    const down = (async () => {
      throw new TypeError('fetch failed')
    }) as unknown as typeof fetch
    const e1 = (await createClient({ fetch: down })
      .autocomplete('abc')
      .catch((x: unknown) => x)) as UsAddressApiError
    expect([e1.code, e1.status]).toEqual(['NETWORK_ERROR', 0])

    const hang = ((_u: string, init: RequestInit) =>
      new Promise((_r, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        )
      })) as unknown as typeof fetch
    const e2 = (await createClient({ fetch: hang, timeoutMs: 5 })
      .autocomplete('abc')
      .catch((x: unknown) => x)) as UsAddressApiError
    expect(e2.code).toBe('TIMEOUT')
  })

  it("the caller's abort rejects with the abort reason, not UsAddressApiError", async () => {
    const hang = ((_u: string, init: RequestInit) =>
      new Promise((_r, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        )
      })) as unknown as typeof fetch
    const ctl = new AbortController()
    const p = createClient({ fetch: hang }).autocomplete('abc', {
      signal: ctl.signal,
    })
    ctl.abort()
    const e = await p.catch((x: unknown) => x)
    expect(e).not.toBeInstanceOf(UsAddressApiError)
    expect((e as Error).name).toBe('AbortError')
  })
})
