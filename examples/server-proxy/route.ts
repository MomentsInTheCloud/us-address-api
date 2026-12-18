// A server route that keeps your secret key (tk_…) off the browser.
// Next.js App Router: app/api/address/route.ts. Any server works the same way.
// Set US_ADDRESS_API_KEY in your server environment.
import { createClient, UsAddressApiError } from 'us-address-api'

const client = createClient({ apiKey: process.env.US_ADDRESS_API_KEY })

export async function POST(req: Request): Promise<Response> {
  const { input } = (await req.json()) as { input?: string }
  if (!input) return Response.json({ error: 'input required' }, { status: 400 })
  try {
    const { suggestions } = await client.autocomplete(input, { limit: 5 })
    return Response.json({ suggestions })
  } catch (e) {
    if (e instanceof UsAddressApiError)
      return Response.json({ error: e.code }, { status: e.status || 502 })
    throw e
  }
}
