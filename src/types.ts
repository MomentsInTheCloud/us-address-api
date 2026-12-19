/** The public wire types of the US Address API, as the SDK exposes them. */

export type Tier = 'tier0' | 'tier1' | 'tier2'

export interface Quota {
  remaining: number
  limit: number
  resets_at: string
}

export interface Balance {
  remaining: number
  floor: number
}

export interface Meta {
  request_id: string
  latency_ms: number
  tier?: Tier
  quota?: Quota
  balance?: Balance
  register_hint?: string
  retry_after_ms?: number
  graduation_hint?: string
  /** A paying key whose credits are under 10 % of the last pack it bought:
   * a checkout link per pack (`links[pack.link]`). */
  balance_hint?: {
    links: Record<string, string>
    packs: {
      pack: 'S' | 'M' | 'L' | 'XL'
      price_usd: number
      credits: number
      link: string
    }[]
  }
  /** `fallback` when the answer came from the live fallback provider
   * instead of our own index. Absent otherwise. */
  source?: 'fallback'
}

/** A form-ready address. `line1` → `address-line1` / Stripe `line1`,
 * `line2` → the unit (`null` when there is none). */
export interface AddressComponents {
  street_number: string
  street_name: string
  city: string
  /** Two-letter USPS code. */
  state: string
  zip: string
  unit: string | null
  line1: string
  line2: string | null
}

/** What `validate` accepts as structured input: any subset of the fields;
 * `line1` / `line2` may stand in for `street_number` + `street_name` / `unit`. */
export interface AddressInputComponents {
  street_number?: string
  street_name?: string
  city?: string
  state?: string
  zip?: string
  unit?: string | null
  line1?: string
  line2?: string | null
}

/** What the user already told the form, sent beside the typed text on
 * autocomplete: addresses there rank first, and nothing is filtered out.
 * `zip` wins over `city` and `state`. */
export interface AutocompleteHints {
  /** 5 digits or ZIP+4. */
  zip?: string
  city?: string
  /** USPS code or state name. */
  state?: string
}

export interface LatLon {
  lat: number
  lon: number
}

export interface Suggestion {
  formatted: string
  components: AddressComponents
  /** 0–1, autocomplete only. Never exactly 1 for a fuzzy match. */
  confidence: number
  lat: number
  lon: number
  /** Whole metres from `near`; present only when `near` was sent, `null`
   * when the address's coordinates are unknown. */
  distance_m?: number | null
}

/** `exact`: found at the house number and place given. `partial`: found, but
 * its position is an estimate along the street, so the house number isn't
 * confirmed. `none`: not found; your input comes back and `lat`/`lon` are
 * `null`. Not a USPS deliverability check. */
export type MatchLevel = 'exact' | 'partial' | 'none'

export interface ValidateResult {
  formatted: string
  components: AddressComponents
  match: MatchLevel
  /** `null` when the place is unknown: always on `none`. */
  lat: number | null
  lon: number | null
  distance_m?: number | null
}

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'QUOTA_EXHAUSTED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'UPSTREAM_UNAVAILABLE'
  | 'NOT_IMPLEMENTED'
  | 'NOT_FOUND'
  | 'NO_SESSION'
  | 'INVALID_TOKEN'
  | 'KEY_REVOKED'
  | 'FORBIDDEN_ORIGIN'
  | 'REGION_NOT_OFFERED'

export interface Envelope<T> {
  ok: boolean
  service: 'address'
  data: T
  meta: Meta
}
