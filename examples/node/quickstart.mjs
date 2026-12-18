// Run: npm install us-address-api && node quickstart.mjs
// No key, no account: the first calls are free.
import { createClient, UsAddressApiError } from 'us-address-api'

const client = createClient({ apiKey: process.env.US_ADDRESS_API_KEY })

try {
  const { suggestions, meta } = await client.autocomplete('393 west forest oa', {
    limit: 3,
  })
  for (const s of suggestions) console.log(s.formatted)
  console.log('tier:', meta.tier)

  const { result } = await client.validate(
    '393 W Forest Oaks Dr, Sanford, NC 27330',
  )
  console.log('match:', result.match, '→', result.formatted)
} catch (e) {
  if (e instanceof UsAddressApiError) {
    console.error(e.code, e.status, e.requestId)
    if (e.links) console.error('more calls:', e.links)
  } else throw e
}
