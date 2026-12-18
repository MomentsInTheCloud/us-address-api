import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAddressAutocomplete } from './autocomplete.js'
import { UsAddressApiError, type UsAddressClient } from './client.js'
import type { Suggestion } from './types.js'

function sug(formatted: string): Suggestion {
  return {
    formatted,
    components: {
      street_number: '1',
      street_name: 'Qzmain Way',
      city: 'Qzton',
      state: 'NC',
      zip: '00000',
      unit: null,
      line1: '1 Qzmain Way',
      line2: null,
    },
    confidence: 0.9,
    lat: 0,
    lon: 0,
  }
}

/** A client whose answers the test releases by hand, per input. */
function manualClient() {
  const calls: Array<{
    input: string
    signal?: AbortSignal
    resolve: (s: Suggestion[]) => void
    reject: (e: unknown) => void
  }> = []
  const client: UsAddressClient = {
    autocomplete: (input, opts) =>
      new Promise((resolve, reject) => {
        calls.push({
          input,
          signal: opts?.signal,
          resolve: (s) =>
            resolve({
              suggestions: s,
              meta: { request_id: 'r', latency_ms: 1 },
            }),
          reject,
        })
      }),
    validate: () => Promise.reject(new Error('unused')),
    register: () => Promise.reject(new Error('unused')),
  }
  return { client, calls }
}

describe('createAddressAutocomplete', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('debounces: one call for a burst of keystrokes, after the pause', async () => {
    const { client, calls } = manualClient()
    const c = createAddressAutocomplete({ client, debounceMs: 100 })
    for (const t of ['1 Q', '1 Qz', '1 Qzm', '1 Qzma']) c.setInput(t)
    expect(calls).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(100)
    expect(calls.map((x) => x.input)).toEqual(['1 Qzma'])
    calls[0]!.resolve([sug('1 Qzmain Way, Qzton, NC 00000')])
    await vi.runAllTimersAsync()
    expect(c.getState()).toMatchObject({ loading: false, open: true })
    expect(c.getState().suggestions).toHaveLength(1)
  })

  it('below minChars: no call, list closed', async () => {
    const { client, calls } = manualClient()
    const c = createAddressAutocomplete({ client, minChars: 3 })
    c.setInput(' 1 ')
    await vi.runAllTimersAsync()
    expect(calls).toHaveLength(0)
    expect(c.getState().open).toBe(false)
  })

  it('a newer keystroke aborts the older call, and a late old answer never shows', async () => {
    const { client, calls } = manualClient()
    const c = createAddressAutocomplete({ client, debounceMs: 0 })
    c.setInput('100 Qzoak')
    await vi.advanceTimersByTimeAsync(0)
    c.setInput('100 Qzoak St')
    await vi.advanceTimersByTimeAsync(0)
    expect(calls[0]!.signal?.aborted).toBe(true)
    calls[1]!.resolve([sug('new')])
    calls[0]!.resolve([sug('old')])
    await vi.runAllTimersAsync()
    expect(c.getState().suggestions.map((s) => s.formatted)).toEqual(['new'])
  })

  it('caches by input: a repeat is answered with no call', async () => {
    const { client, calls } = manualClient()
    const c = createAddressAutocomplete({ client, debounceMs: 0 })
    c.setInput('200 Qzelm')
    await vi.advanceTimersByTimeAsync(0)
    calls[0]!.resolve([sug('200 Qzelm Street')])
    await vi.runAllTimersAsync()
    c.setInput('200 Qzelm S')
    await vi.advanceTimersByTimeAsync(0)
    c.setInput('200 Qzelm') // backspace
    await vi.runAllTimersAsync()
    expect(calls).toHaveLength(2)
    expect(c.getState().suggestions[0]!.formatted).toBe('200 Qzelm Street')
  })

  it('keyboard: move wraps, select fills the input and calls onSelect', async () => {
    const { client, calls } = manualClient()
    const onSelect = vi.fn()
    const c = createAddressAutocomplete({ client, debounceMs: 0, onSelect })
    c.setInput('300 Qzpine')
    await vi.advanceTimersByTimeAsync(0)
    calls[0]!.resolve([sug('A'), sug('B'), sug('C')])
    await vi.runAllTimersAsync()
    c.move(1)
    expect(c.getState().activeIndex).toBe(0)
    c.move(-1)
    expect(c.getState().activeIndex).toBe(2)
    expect(c.select()?.formatted).toBe('C')
    expect(onSelect).toHaveBeenCalledWith(sug('C'))
    expect(c.getState()).toMatchObject({
      input: 'C',
      open: false,
      suggestions: [],
    })
  })

  it('an API error is state and onError; the list closes', async () => {
    const { client, calls } = manualClient()
    const onError = vi.fn()
    const c = createAddressAutocomplete({ client, debounceMs: 0, onError })
    c.setInput('400 Qzash')
    await vi.advanceTimersByTimeAsync(0)
    const e = new UsAddressApiError({
      status: 402,
      code: 'QUOTA_EXHAUSTED',
      message: 'x',
      links: { register: 'https://api.usaddress.dev/register' },
    })
    calls[0]!.reject(e)
    await vi.runAllTimersAsync()
    expect(c.getState()).toMatchObject({ error: e, open: false })
    expect(onError).toHaveBeenCalledWith(e)
  })

  it('subscribe sees every change; destroy stops calls', async () => {
    const { client, calls } = manualClient()
    const c = createAddressAutocomplete({ client, debounceMs: 10 })
    const seen: string[] = []
    const off = c.subscribe((s) => seen.push(s.input))
    c.setInput('500 Qzbay')
    expect(seen).toContain('500 Qzbay')
    off()
    c.destroy()
    await vi.runAllTimersAsync()
    expect(calls).toHaveLength(0)
  })

  it('hints: a whole ZIP rides on the call, a half-typed one is held back; the cache keeps answers per hint', async () => {
    const seen: Array<Record<string, unknown>> = []
    const client: UsAddressClient = {
      autocomplete: async (input, opts) => {
        seen.push({ input, zip: opts?.zip, state: opts?.state })
        return {
          suggestions: [sug(`${input} @ ${opts?.zip ?? '-'}`)],
          meta: { request_id: 'r', latency_ms: 1 },
        }
      },
      validate: () => Promise.reject(new Error('unused')),
      register: () => Promise.reject(new Error('unused')),
    }
    const c = createAddressAutocomplete({
      client,
      debounceMs: 0,
      hints: { zip: '005', state: 'NC' },
    })
    c.setInput('12 Qzmain')
    await vi.runAllTimersAsync()
    c.setHints({ zip: '00501' })
    c.setInput('12 Qzmai')
    await vi.runAllTimersAsync()
    c.setInput('12 Qzmain')
    await vi.runAllTimersAsync()
    expect(seen).toEqual([
      { input: '12 Qzmain', zip: undefined, state: 'NC' },
      { input: '12 Qzmai', zip: '00501', state: undefined },
      { input: '12 Qzmain', zip: '00501', state: undefined },
    ])
    expect(c.getState().suggestions[0]!.formatted).toBe('12 Qzmain @ 00501')
  })
})
