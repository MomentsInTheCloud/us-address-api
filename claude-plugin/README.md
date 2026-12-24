# US Address API for Claude Code

Look up and check US addresses while you work, and add an address field to the app you're building. It works with no key.

## Install

```sh
claude plugin marketplace add MomentsInTheCloud/us-address-api
claude plugin install us-address-api@usaddress
```

Restart Claude Code if it was open.

## What you get

- **Two read-only tools:** `autocomplete_address` suggests full addresses for partial text, and `validate_address` checks one complete address.
- **One skill, `us-address-form`:** Claude uses it when you build a form that asks for a US address.

Try: _"Is 393 W Forest Oaks Dr, Sanford, NC 27330 a real address?"_ or _"Add address autocomplete to my checkout form."_

## What it sends

The addresses that Claude looks up go to `https://api.usaddress.dev`. The plugin runs no code of its own on your computer. [Privacy](https://usaddress.dev/privacy/).

## More calls

The plugin uses the [free allowance with no key](https://usaddress.dev/docs/limits/). To use your own key, add the server yourself instead: [Use your key](https://usaddress.dev/docs/mcp/#use-your-key).

US addresses only. It is not a USPS deliverability check.
