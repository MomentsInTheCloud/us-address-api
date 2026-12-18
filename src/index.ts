/**
 * us-address-api — US address autocomplete & validation.
 *
 *     import { createClient } from 'us-address-api'
 *     const client = createClient() // no key needed to start
 *     const { suggestions } = await client.autocomplete('393 west forest oa')
 *     const { result } = await client.validate('393 W Forest Oaks Dr, Sanford, NC 27330')
 *
 * React: `import { AddressInput } from 'us-address-api/react'`.
 */
export {
  createClient,
  UsAddressApiError,
  DEFAULT_BASE_URL,
  SDK_VERSION,
  type ClientOptions,
  type CallOptions,
  type RegisterOptions,
  type AutocompleteOptions,
  type ValidateOptions,
  type AutocompleteResponse,
  type ValidateResponse,
  type RegisterResponse,
  type UsAddressClient,
} from './client.js'
export {
  createAddressAutocomplete,
  type AddressAutocompleteController,
  type AutocompleteControllerOptions,
  type AutocompleteState,
} from './autocomplete.js'
export type * from './types.js'
