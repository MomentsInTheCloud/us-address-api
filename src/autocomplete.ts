import type { UsAddressApiError, UsAddressClient } from './client.js'
import type { AutocompleteHints, LatLon, Suggestion } from './types.js'

/**
 * A framework-free autocomplete controller: debounce, cancel the call a
 * newer keystroke made stale, never let a slow old answer overwrite a newer
 * one, cache recent answers (each saves a metered call), and keep the
 * keyboard highlight. `<AddressInput />` (`us-address-api/react`) is a thin
 * view over it; any other framework can subscribe the same way.
 */

export interface AutocompleteState {
  input: string
  suggestions: Suggestion[]
  /** Index into `suggestions`, or -1. */
  activeIndex: number
  loading: boolean
  error: UsAddressApiError | null
  /** True while the list should show (suggestions present, not dismissed). */
  open: boolean
}

export interface AutocompleteControllerOptions {
  client: UsAddressClient
  /** Wait after the last keystroke. Default 150 ms. */
  debounceMs?: number
  /** Characters (trimmed) before the first call. Default 3. */
  minChars?: number
  /** Suggestions per call, 1–10. Default 5. */
  limit?: number
  near?: LatLon
  /** ZIP / city / state the user already gave (a ZIP-first form): those
   * addresses rank first, nothing is filtered out. A ZIP is sent only once
   * it is complete (5 digits or ZIP+4), so a half-typed one is no error. */
  hints?: AutocompleteHints
  /** Answers kept, by exact input. Default 50; 0 turns the cache off. */
  cacheSize?: number
  onSelect?: (suggestion: Suggestion) => void
  onError?: (error: UsAddressApiError) => void
}

export interface AddressAutocompleteController {
  getState(): AutocompleteState
  subscribe(listener: (state: AutocompleteState) => void): () => void
  setInput(text: string): void
  /** Move the highlight by `delta`, wrapping. */
  move(delta: number): void
  /** Pick a suggestion (the highlighted one by default): the input becomes
   * its `formatted` line and the list closes. */
  select(index?: number): Suggestion | null
  /** Close the list, keep the text. */
  dismiss(): void
  setNear(near: LatLon | undefined): void
  /** Applies from the next call; the cache keeps answers per hint. */
  setHints(hints: AutocompleteHints | undefined): void
  destroy(): void
}

const INITIAL: AutocompleteState = {
  input: '',
  suggestions: [],
  activeIndex: -1,
  loading: false,
  error: null,
  open: false,
}

export function createAddressAutocomplete(
  options: AutocompleteControllerOptions,
): AddressAutocompleteController {
  const debounceMs = options.debounceMs ?? 150
  const minChars = options.minChars ?? 3
  const limit = options.limit ?? 5
  const cacheSize = options.cacheSize ?? 50
  let near = options.near
  let hints = usableHints(options.hints)
  let state: AutocompleteState = INITIAL
  const listeners = new Set<(s: AutocompleteState) => void>()
  const cache = new Map<string, Suggestion[]>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let inflight: AbortController | undefined
  let seq = 0
  let destroyed = false

  const cacheKey = (input: string) =>
    [
      input,
      near ? `${near.lat},${near.lon}` : '',
      hints.zip ?? '',
      hints.city ?? '',
      hints.state ?? '',
    ].join('\u0000')

  function set(patch: Partial<AutocompleteState>): void {
    state = { ...state, ...patch }
    for (const l of listeners) l(state)
  }

  function cancel(): void {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    inflight?.abort()
    inflight = undefined
  }

  function show(suggestions: Suggestion[]): void {
    set({
      suggestions,
      activeIndex: -1,
      loading: false,
      error: null,
      open: suggestions.length > 0,
    })
  }

  async function run(input: string, mySeq: number): Promise<void> {
    const ctl = new AbortController()
    inflight = ctl
    set({ loading: true })
    try {
      const { suggestions } = await options.client.autocomplete(input, {
        limit,
        near,
        ...hints,
        signal: ctl.signal,
      })
      if (mySeq !== seq || destroyed) return
      if (cacheSize > 0) {
        cache.delete(cacheKey(input))
        cache.set(cacheKey(input), suggestions)
        while (cache.size > cacheSize) {
          cache.delete(cache.keys().next().value as string)
        }
      }
      show(suggestions)
    } catch (e) {
      if (mySeq !== seq || destroyed || ctl.signal.aborted) return
      const error = e as UsAddressApiError
      set({ loading: false, error, suggestions: [], open: false })
      options.onError?.(error)
    } finally {
      if (inflight === ctl) inflight = undefined
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setInput(text) {
      if (destroyed) return
      cancel()
      const mySeq = ++seq
      set({ input: text })
      const q = text.trim()
      if (q.length < minChars) {
        show([])
        return
      }
      const hit = cacheSize > 0 ? cache.get(cacheKey(q)) : undefined
      if (hit) {
        show(hit)
        return
      }
      timer = setTimeout(() => {
        timer = undefined
        void run(q, mySeq)
      }, debounceMs)
    },
    move(delta) {
      const n = state.suggestions.length
      if (n === 0) return
      const from =
        state.activeIndex < 0 ? (delta > 0 ? -1 : 0) : state.activeIndex
      set({ activeIndex: (((from + delta) % n) + n) % n, open: true })
    },
    select(index) {
      const i = index ?? state.activeIndex
      const s = state.suggestions[i]
      if (!s) return null
      cancel()
      seq++
      set({
        input: s.formatted,
        suggestions: [],
        activeIndex: -1,
        loading: false,
        open: false,
      })
      options.onSelect?.(s)
      return s
    },
    dismiss() {
      set({ open: false, activeIndex: -1 })
    },
    setNear(next) {
      near = next
    },
    setHints(next) {
      hints = usableHints(next)
    },
    destroy() {
      destroyed = true
      cancel()
      listeners.clear()
    },
  }
}

const ZIP = /^\d{5}(-?\d{4})?$/

/** The hints worth sending: trimmed, blanks dropped, a ZIP only when whole. */
function usableHints(h: AutocompleteHints | undefined): AutocompleteHints {
  const out: AutocompleteHints = {}
  const zip = h?.zip?.trim()
  if (zip && ZIP.test(zip)) out.zip = zip
  const city = h?.city?.trim()
  if (city) out.city = city
  const state = h?.state?.trim()
  if (state) out.state = state
  return out
}
