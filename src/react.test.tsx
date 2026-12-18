import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { UsAddressClient } from './client.js'
import { AddressInput } from './react.js'

const client: UsAddressClient = {
  autocomplete: () => Promise.reject(new Error('not in SSR')),
  validate: () => Promise.reject(new Error('unused')),
  register: () => Promise.reject(new Error('unused')),
}

describe('<AddressInput /> markup', () => {
  it('renders an ARIA combobox wired to a hidden listbox', () => {
    const html = renderToStaticMarkup(
      <AddressInput
        client={client}
        onSelect={() => undefined}
        inputProps={{ name: 'address', id: 'addr' }}
      />,
    )
    expect(html).toContain('role="combobox"')
    expect(html).toContain('aria-autocomplete="list"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('role="listbox"')
    expect(html).toContain('hidden=""')
    expect(html).toContain('name="address"')
    expect(html).toContain('id="addr"')
    expect(html).toMatch(/autoComplete="off"/i)
    const controls = /aria-controls="([^"]+)"/.exec(html)?.[1]
    expect(controls).toBeTruthy()
    expect(html).toContain(`<ul id="${controls}"`)
  })

  it('unstyled leaves styling to the caller', () => {
    const html = renderToStaticMarkup(
      <AddressInput client={client} onSelect={() => undefined} unstyled />,
    )
    expect(html).not.toContain('style=')
    expect(html).toContain('data-us-address="input"')
  })
})
