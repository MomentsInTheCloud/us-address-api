// npm install us-address-api
import { useState } from 'react'
import { AddressInput } from 'us-address-api/react'

export function AddressForm() {
  const [form, setForm] = useState({
    line1: '',
    line2: '',
    city: '',
    state: '',
    zip: '',
  })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  return (
    <form>
      <AddressInput
        placeholder="Start typing an address"
        // No key needed to start. In production pass a publishable key:
        // apiKey="pk_…"
        onSelect={(s) =>
          setForm({
            line1: s.components.line1,
            line2: s.components.line2 ?? '',
            city: s.components.city,
            state: s.components.state,
            zip: s.components.zip,
          })
        }
      />
      <input value={form.line1} onChange={set('line1')} autoComplete="address-line1" />
      <input value={form.line2} onChange={set('line2')} autoComplete="address-line2" />
      <input value={form.city} onChange={set('city')} autoComplete="address-level2" />
      <input value={form.state} onChange={set('state')} autoComplete="address-level1" />
      <input value={form.zip} onChange={set('zip')} autoComplete="postal-code" />
    </form>
  )
}
