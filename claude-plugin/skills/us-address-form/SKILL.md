---
name: us-address-form
description: Add US address autocomplete or address checking to an app with the US Address API. Use when building or fixing a checkout, shipping, signup, lead or booking form that asks for a US address, or when code needs to standardize or check US addresses.
---

# Add US addresses to an app

The US Address API suggests full addresses as a person types and checks complete ones. US addresses only. It works with no key while you build.

The `autocomplete_address` and `validate_address` tools in this plugin are for you, while you work. **The app you're building must call the API itself**; its visitors don't go through this plugin.

## Pick the way in

- **React 18 or later:** `npm install us-address-api`, then `<AddressInput />` from `us-address-api/react`. Read https://usaddress.dev/docs/react/ for a complete form and the props.
- **Another framework, or plain JavaScript:** `createAddressAutocomplete()` from the same package, shown below. With no build step, import it from `https://esm.sh/us-address-api`.
- **Any other language, or a server:** call the API over HTTP, as below.

## Without React

```js
import { createClient, createAddressAutocomplete } from 'us-address-api'

const ac = createAddressAutocomplete({
  client: createClient(), // on a live site: createClient({ apiKey: 'pk_…' })
  onSelect: ({ components: c }) => fillForm(c),
  onError: () => {}, // leave the form usable
})
ac.subscribe(({ open, suggestions, activeIndex }) => {
  // draw suggestions[i].formatted while `open` is true
})
search.addEventListener('input', () => ac.setInput(search.value))
// arrow keys: ac.move(1) / ac.move(-1) · Enter or click: ac.select(i) · Escape: ac.dismiss()
```

## The two calls

Both are `POST` with a JSON body. There is no `GET` form.

```bash
curl -s https://api.usaddress.dev/address/autocomplete \
  -H 'content-type: application/json' \
  -d '{"input": "393 west forest oa", "limit": 5}'

curl -s https://api.usaddress.dev/address/validate \
  -H 'content-type: application/json' \
  -d '{"address": "393 W Forest Oaks Dr, Sanford, NC 27330"}'
```

Every answer is `{ ok, service, data, meta }`. Autocomplete returns `data.suggestions[]`, each with `formatted` (one line), `components`, `confidence`, `lat` and `lon`. Validate takes `address` (one line) or `components` (`line1`, `line2`, `city`, `state`, `zip`), not both, and returns `data.formatted`, `data.components` and `data.match`:

- `exact`: found at that house number and place.
- `partial`: found, but the house number isn't confirmed. Ask the person to check it.
- `none`: not found. Let the person keep what they typed.

The npm client gives you the same data without the envelope: `(await client.autocomplete(text)).suggestions` and `(await client.validate(address)).result`.

It is not a USPS deliverability check. Don't describe it as one in the app.

## Fill the form

Put the search box above the address fields, as its own input with `autocomplete="off"`, and fill the fields when a suggestion is picked. If `line2` is `null`, keep a unit the person already typed.

| `components` field            | HTML `autocomplete` | Stripe        | Shopify         |
| ----------------------------- | ------------------- | ------------- | --------------- |
| `line1`                       | `address-line1`     | `line1`       | `address1`      |
| `line2` (the unit, or `null`) | `address-line2`     | `line2`       | `address2`      |
| `city`                        | `address-level2`    | `city`        | `city`          |
| `state` (two letters)         | `address-level1`    | `state`       | `province_code` |
| `zip`                         | `postal-code`       | `postal_code` | `zip`           |

## Rules that keep the form working

1. Keep every field editable, and let people type an address that isn't suggested. If a call fails for any reason, the form must still submit.
2. Validate once, on submit, and only if the person typed or changed the address by hand. `partial` and `none` are a reason to ask once, never to block.
3. Wait about 150 ms after the last keystroke, start at 3 characters, and drop answers older than the newest input. The npm package does this already.
4. On `402`, stop calling: the calls are used up. On `429`, wait `meta.retry_after_ms`. The npm package doesn't do this for you: `onError` gets an error with `status` and `retryAfterMs`.

## Keys

- Start with no key. For a live site or more calls, the person can get a free key at https://usaddress.dev/account/#get-key.
- **Ask before registering or buying.** Registering accepts the Terms, so it is the person's decision.
- A secret key (`tk_…`) stays on the server, in an environment variable. Never put it in a page or a commit.
- In a web page, use a website key (`pk_…`), which works only from the sites it lists: https://usaddress.dev/docs/quickstart/#call-it-from-a-web-page

Current limits: https://usaddress.dev/docs/limits/. Errors: https://usaddress.dev/docs/errors/.
