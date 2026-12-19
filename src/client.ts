import type {
  AddressInputComponents,
  Envelope,
  ErrorCode,
  AutocompleteHints,
  LatLon,
  Meta,
  Suggestion,
  Tier,
  ValidateResult,
} from './types.js'

export const DEFAULT_BASE_URL = 'https://api.usaddress.dev'
export const DEFAULT_TIMEOUT_MS = 10_000
export const SDK_VERSION = '0.1.2'

export interface ClientOptions {
  /** A `tk_…` key from `register()`. Omit it to call with no key (a small
   * daily allowance per caller). Keep it server-side in production. */
  apiKey?: string
  baseUrl?: string
  /** Defaults to the global `fetch` (Node ≥ 18, browsers, Workers, Deno, Bun). */
  fetch?: typeof fetch
  /** Per-call timeout; 0 turns it off. Default 10 s. */
  timeoutMs?: number
}

export interface CallOptions {
  /** Cancels the call; an aborted call rejects with the signal's reason
   * (an `AbortError`), never with `UsAddressApiError`. */
  signal?: AbortSignal
}

export interface AutocompleteOptions extends CallOptions, AutocompleteHints {
  /** 1–10, default 5. */
  limit?: number
  /** Biases suggestions toward this point and adds `distance_m`. */
  near?: LatLon
}

export interface ValidateOptions extends CallOptions {
  /** Adds `distance_m` to the result; never changes `match`. */
  near?: LatLon
}

export interface RegisterOptions extends CallOptions {
  /** Accepts the Terms, https://usaddress.dev/terms/. */
  acceptTerms: true
}

export interface AutocompleteResponse {
  suggestions: Suggestion[]
  meta: Meta
}

export interface ValidateResponse {
  result: ValidateResult
  meta: Meta
}

export interface RegisterResponse {
  apiKey: string
  tier: Tier
  meta: Meta
}

/** Every failure the client reports, except a caller's own abort. */
export class UsAddressApiError extends Error {
  override readonly name = 'UsAddressApiError'
  /** HTTP status; 0 when no response arrived (network error or timeout). */
  readonly status: number
  readonly code: ErrorCode | 'NETWORK_ERROR' | 'TIMEOUT' | 'BAD_RESPONSE'
  readonly reason: string | undefined
  /** Field-level problems on a 400. */
  readonly errors: unknown[] | undefined
  /** On a 402: where to get more calls (`register`, `checkout`, …). Open
   * the URL; no lookup needed. */
  readonly links: Record<string, string> | undefined
  /** On a 429: how long to wait. */
  readonly retryAfterMs: number | undefined
  readonly requestId: string | undefined
  readonly meta: Meta | undefined

  constructor(init: {
    status: number
    code: UsAddressApiError['code']
    message: string
    reason?: string
    errors?: unknown[]
    links?: Record<string, string>
    retryAfterMs?: number
    meta?: Meta
    cause?: unknown
  }) {
    super(
      init.message,
      init.cause === undefined ? undefined : { cause: init.cause },
    )
    this.status = init.status
    this.code = init.code
    this.reason = init.reason
    this.errors = init.errors
    this.links = init.links
    this.retryAfterMs = init.retryAfterMs
    this.meta = init.meta
    this.requestId = init.meta?.request_id
  }
}

export interface UsAddressClient {
  /** Ranked suggestions for partial text, as a user types it. */
  autocomplete(
    input: string,
    options?: AutocompleteOptions,
  ): Promise<AutocompleteResponse>
  /** Check one complete address: free text, or structured components. */
  validate(
    address: string | AddressInputComponents,
    options?: ValidateOptions,
  ): Promise<ValidateResponse>
  /** A free key, usable at once. Send it as `apiKey`. `acceptTerms: true`
   * accepts the Terms (https://usaddress.dev/terms/); the API refuses a
   * sign-up without it. An AI agent should ask its user first. */
  register(email: string, options: RegisterOptions): Promise<RegisterResponse>
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** A client for the US Address API. No key needed to start:
 *
 *     const client = createClient()
 *     const { suggestions } = await client.autocomplete('393 west forest oa')
 */
export function createClient(options: ClientOptions = {}): UsAddressClient {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const fetchImpl = options.fetch ?? globalThis.fetch
  if (typeof fetchImpl !== 'function') {
    throw new TypeError(
      'us-address-api: no global fetch; pass `fetch` in createClient options',
    )
  }

  async function post<T>(
    path: string,
    body: Record<string, unknown>,
    call: CallOptions | undefined,
    auth: boolean,
  ): Promise<{ data: T; meta: Meta }> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      accept: 'application/json',
    }
    if (auth && options.apiKey) {
      headers.authorization = `Bearer ${options.apiKey}`
    }

    const controller = new AbortController()
    const callerSignal = call?.signal
    if (callerSignal?.aborted) throw callerSignal.reason
    const onAbort = () => controller.abort(callerSignal?.reason)
    callerSignal?.addEventListener('abort', onAbort, { once: true })
    let timedOut = false
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true
            controller.abort()
          }, timeoutMs)
        : undefined

    let res: Response
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      })
    } catch (cause) {
      if (callerSignal?.aborted) throw callerSignal.reason
      throw new UsAddressApiError({
        status: 0,
        code: timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: timedOut
          ? `us-address-api: no response within ${timeoutMs} ms`
          : `us-address-api: request failed (${cause instanceof Error ? cause.message : String(cause)})`,
        cause,
      })
    } finally {
      if (timer !== undefined) clearTimeout(timer)
      callerSignal?.removeEventListener('abort', onAbort)
    }

    let env: unknown
    try {
      env = await res.json()
    } catch (cause) {
      throw new UsAddressApiError({
        status: res.status,
        code: 'BAD_RESPONSE',
        message: `us-address-api: HTTP ${res.status} with a body that is not JSON`,
        cause,
      })
    }
    if (!isObject(env) || !isObject(env.meta) || !('data' in env)) {
      throw new UsAddressApiError({
        status: res.status,
        code: 'BAD_RESPONSE',
        message: `us-address-api: HTTP ${res.status} without the {ok, data, meta} envelope`,
      })
    }
    const e = env as unknown as Envelope<unknown>
    if (e.ok === true && res.ok) return { data: e.data as T, meta: e.meta }

    const data = isObject(e.data) ? e.data : {}
    const code = (
      typeof data.code === 'string' ? data.code : 'INTERNAL_ERROR'
    ) as ErrorCode
    const reason = typeof data.reason === 'string' ? data.reason : undefined
    const retryHeader = Number(res.headers.get('retry-after'))
    const retryAfterMs =
      e.meta.retry_after_ms ??
      (Number.isFinite(retryHeader) && retryHeader > 0
        ? retryHeader * 1000
        : undefined)
    throw new UsAddressApiError({
      status: res.status,
      code,
      message: `us-address-api: HTTP ${res.status} ${code}${reason ? ` (${reason})` : ''}`,
      reason,
      errors: Array.isArray(data.errors) ? data.errors : undefined,
      links: isObject(data.links)
        ? (data.links as Record<string, string>)
        : undefined,
      retryAfterMs,
      meta: e.meta,
    })
  }

  return {
    async autocomplete(input, opts = {}) {
      const body: Record<string, unknown> = { input }
      if (opts.limit !== undefined) body.limit = opts.limit
      if (opts.near !== undefined) body.near = opts.near
      for (const k of ['zip', 'city', 'state'] as const) {
        const v = opts[k]?.trim()
        if (v) body[k] = v
      }
      const { data, meta } = await post<{ suggestions: Suggestion[] }>(
        '/address/autocomplete',
        body,
        opts,
        true,
      )
      return { suggestions: data.suggestions, meta }
    },

    async validate(address, opts = {}) {
      const body: Record<string, unknown> =
        typeof address === 'string' ? { address } : { components: address }
      if (opts.near !== undefined) body.near = opts.near
      const { data, meta } = await post<ValidateResult>(
        '/address/validate',
        body,
        opts,
        true,
      )
      return { result: data, meta }
    },

    async register(email, opts) {
      const { data, meta } = await post<{ api_key: string; tier: Tier }>(
        '/register',
        { email, accept_terms: opts.acceptTerms },
        opts,
        false,
      )
      return { apiKey: data.api_key, tier: data.tier, meta }
    },
  }
}
