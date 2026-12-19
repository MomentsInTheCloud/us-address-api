# us-address-api

**US address autocomplete & validation. Your first calls need no API key, no account and no billing.**

```sh
npm install us-address-api
```

```js
import { createClient } from 'us-address-api'

const client = createClient() // no key needed to start

const { suggestions } = await client.autocomplete('393 west forest oa')
// suggestions[0].formatted → "393 West Forest Oaks Drive, Sanford, NC 27330"

const { result } = await client.validate('393 W Forest Oaks Dr, Sanford, NC 27330')
// result.match → "exact" | "partial" | "none"
```

Zero dependencies. It runs on Node ≥ 18, in browsers, on Cloudflare Workers, Deno and Bun: anywhere with `fetch`. ESM, with types included.

## Drop-in React field

```jsx
import { AddressInput } from 'us-address-api/react'

<AddressInput
  onSelect={(s) => {
    form.line1 = s.components.line1 // "393 West Forest Oaks Drive"
    form.line2 = s.components.line2 // "Apt 4B" or null
    form.city = s.components.city
    form.state = s.components.state // "NC"
    form.zip = s.components.zip
  }}
/>
```

It is an accessible combobox (WAI-ARIA): arrow keys move, Enter picks, Escape closes. It debounces keystrokes, cancels stale calls and caches repeats, so each keystroke burst costs one call. Style it through `className`, or pass `unstyled` and use the `data-us-address` attributes. Needs React ≥ 18.

Using another framework? `createAddressAutocomplete({ client })` is the same behaviour without React: `setInput`, `move`, `select`, `subscribe`.

## Components are form-ready

Every result carries `components`: `{ street_number, street_name, city, state, zip, unit, line1, line2 }`.

| Your form field | Use |
| --- | --- |
| HTML `autocomplete="address-line1"`, Stripe `line1`, Shopify `address1` | `line1` |
| `address-line2`, Stripe `line2`, Shopify `address2` | `line2` (the unit, or `null`) |
| city / state / postal code | `city`, `state` (two letters), `zip` |

`unit` and `line2` are `null` when there is no unit, never missing.

## Validation

```js
await client.validate('393 W Forest Oaks Dr Apt 4, Sanford, NC 27330')
await client.validate({ line1: '393 W Forest Oaks Dr', line2: 'Apt 4', zip: '27330' })
```

- `exact`: we found the address at the house number and place you gave. `formatted` and `components` are its canonical form. A unit you sent is kept.
- `partial`: found, but its position is an estimate along the street, so the house number isn't confirmed. Ask the user to check it.
- `none`: not found. Your input comes back, and `lat` and `lon` are `null`. Offer `autocomplete` on the same text.

`match` is not a USPS deliverability check.

## Keys, quotas and errors

With no key you get a small daily allowance per caller. For more, get a free key:

```js
const { apiKey } = await createClient().register('you@example.com', {
  acceptTerms: true, // you accept https://usaddress.dev/terms/
})
const client = createClient({ apiKey })
```

Keep that secret key (`tk_…`) on your server. Anyone can read a key that is in a web page.

### In a web page

A page uses a **publishable key** (`pk_…`). It works only from the websites you list, and its calls count against your secret key's allowance and credits. Make it once, from a terminal:

```sh
curl -X POST https://api.usaddress.dev/keys/publishable \
  -H "Authorization: Bearer $US_ADDRESS_SECRET_KEY" \
  -H "Content-Type: application/json" \
  -d '{"origins": ["https://www.example.com"], "daily_limit": 2000}'
# → data.publishable_key
```

```jsx
const client = createClient({ apiKey: 'pk_…' }) // safe to ship in the page

<AddressInput client={client} onSelect={fillForm} />
```

- List each origin exactly: `https://example.com` and `https://www.example.com` are two. Add `http://localhost:3000` to use the key in development. Any other website gets a `401`.
- `daily_limit` is optional, and we recommend it. A script can fake the website it calls from, and the limit caps what it could use up in a day.
- `GET /keys/publishable` lists your publishable keys. `DELETE /keys/publishable/<key>` stops one within about a minute.
- Replacing your secret key doesn't change them.

Every failure is a `UsAddressApiError` with `status`, `code` and `requestId`:

```js
import { UsAddressApiError } from 'us-address-api'

try {
  await client.autocomplete(text)
} catch (e) {
  if (e instanceof UsAddressApiError && e.code === 'QUOTA_EXHAUSTED') {
    console.log(e.links) // { register }, or one checkout link per credit pack: open it, no lookup needed
  }
}
```

| `code` | When |
| --- | --- |
| `VALIDATION_ERROR` (400) | A bad field: `e.errors` |
| `UNAUTHORIZED` (401) | A bad or revoked key. It never falls back to no-key. |
| `QUOTA_EXHAUSTED` (402) | Out of calls: `e.links` |
| `RATE_LIMITED` (429) | Too fast: `e.retryAfterMs` |
| `INTERNAL_ERROR` / `UPSTREAM_UNAVAILABLE` (5xx) | Our side: quote `e.requestId` |
| `NETWORK_ERROR` / `TIMEOUT` (status 0) | No answer arrived |

Pass `signal` to cancel a call. A cancelled call rejects with your signal's `AbortError`, not with `UsAddressApiError`. `timeoutMs` (default 10 s) bounds each call.

## Options

```ts
createClient({
  apiKey?: string,
  baseUrl?: string,   // default https://api.usaddress.dev
  fetch?: typeof fetch,
  timeoutMs?: number, // default 10000; 0 = none
})
client.autocomplete(input, { limit?: 1–10, near?: { lat, lon }, zip?, city?, state?, signal? })
client.validate(addressOrComponents, { near?: { lat, lon }, signal? })
```

`near` biases suggestions toward a point and adds `distance_m` (whole metres) to each result.

`zip`, `city` and `state` are what the user already gave, for example in a form that asks for the ZIP first. Addresses there rank first. Nothing is filtered out: when nothing matches there, the usual suggestions come back. `zip` wins over `city` and `state`. The API refuses a half-typed ZIP (400), so send `zip` only once it has five digits; `<AddressInput zip={zip} />` takes the same three props and does that for you.

```ts
const suggestions = await client.autocomplete('393 west for', { zip: '27330' })
```

## For AI agents

- MCP server (Streamable HTTP): `https://api.usaddress.dev/mcp`, with tools `autocomplete_address` and `validate_address`.
- Machine-readable docs: `https://api.usaddress.dev/llms.txt` and `https://api.usaddress.dev/openapi.json`.
- The raw API is `POST /address/autocomplete` with a JSON body `{ "input", "limit" }`. There is no `GET ?q=`.

## Data sources

- Address points: the US DOT [National Address Database](https://www.transportation.gov/gis/national-address-database) (public domain) and [OpenAddresses](https://openaddresses.io).
- Postal city names for addresses whose sources carry none: [GeoNames](https://www.geonames.org) postal codes, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

US addresses only. Not affiliated with the `usaddress` Python parsing library. Questions: info@momentsinthecloudinc.com.

## Examples

- [`examples/node`](examples/node/quickstart.mjs): autocomplete and validate from Node, no key.
- [`examples/browser`](examples/browser/index.html): a plain web page, no build step, no key.
- [`examples/react`](examples/react/AddressForm.jsx): `<AddressInput />` filling a checkout form.
- [`examples/server-proxy`](examples/server-proxy/route.ts): a server route that keeps your secret key off the browser.
- [`examples/ai-tools`](examples/ai-tools/README.md): add the MCP server to Claude Code, Cursor or VS Code.

## Contributing

Issues and pull requests are welcome here. The package is published to npm as [`us-address-api`](https://www.npmjs.com/package/us-address-api).

MIT licensed.
