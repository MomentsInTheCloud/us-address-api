import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import {
  createAddressAutocomplete,
  type AddressAutocompleteController,
} from './autocomplete.js'
import {
  createClient,
  type UsAddressApiError,
  type UsAddressClient,
} from './client.js'
import type { LatLon, Suggestion } from './types.js'

export type { Suggestion } from './types.js'

export interface AddressInputProps {
  /** Called with the picked address. Map `s.components.line1`, `line2`,
   * `city`, `state`, `zip` straight onto your form. */
  onSelect: (suggestion: Suggestion) => void
  /** A client from `createClient()`. Default: a no-key client. */
  client?: UsAddressClient
  /** Shortcut for `createClient({ apiKey })` when no `client` is given. In a
   * browser this key is public: use a key meant for it, or proxy. */
  apiKey?: string
  placeholder?: string
  /** Initial text (uncontrolled). */
  defaultValue?: string
  debounceMs?: number
  minChars?: number
  limit?: number
  near?: LatLon
  /** What the user already gave elsewhere in the form (a ZIP-first form):
   * addresses there rank first; nothing is filtered out. Send the field
   * values as they are; a half-typed ZIP is held back until it is whole. */
  zip?: string
  city?: string
  state?: string
  onError?: (error: UsAddressApiError) => void
  /** Classes for the wrapper; the input, list and items have stable
   * `data-us-address` attributes for styling. */
  className?: string
  /** Extra attributes for the `<input>` (name, id, required, …). */
  inputProps?: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'onKeyDown' | 'role'
  >
  renderSuggestion?: (suggestion: Suggestion, active: boolean) => ReactNode
  /** Inline styles off: bring your own CSS. */
  unstyled?: boolean
}

const styles: Record<string, CSSProperties> = {
  wrap: { position: 'relative' },
  input: { width: '100%', boxSizing: 'border-box' },
  list: {
    position: 'absolute',
    zIndex: 10,
    left: 0,
    right: 0,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    background: 'Canvas',
    color: 'CanvasText',
    border: '1px solid GrayText',
    borderTop: 'none',
    maxHeight: '16rem',
    overflowY: 'auto',
  },
  item: { padding: '0.4rem 0.6rem', cursor: 'pointer' },
  active: { background: 'Highlight', color: 'HighlightText' },
}

/**
 * A drop-in US address field: an accessible combobox (WAI-ARIA 1.2) over
 * `/address/autocomplete`. Arrow keys move, Enter picks, Escape closes.
 *
 *     <AddressInput onSelect={(s) => setAddress(s.components)} />
 */
export function AddressInput(props: AddressInputProps) {
  const {
    onSelect,
    client,
    apiKey,
    placeholder = 'Start typing an address',
    defaultValue,
    debounceMs,
    minChars,
    limit,
    near,
    zip,
    city,
    state: stateHint,
    onError,
    className,
    inputProps,
    renderSuggestion,
    unstyled,
  } = props
  const listId = useId()
  const callbacks = useRef({ onSelect, onError })
  callbacks.current = { onSelect, onError }

  const controller: AddressAutocompleteController = useMemo(() => {
    const c = createAddressAutocomplete({
      client: client ?? createClient({ apiKey }),
      debounceMs,
      minChars,
      limit,
      near,
      hints: { zip, city, state: stateHint },
      onSelect: (s) => callbacks.current.onSelect(s),
      onError: (e) => callbacks.current.onError?.(e),
    })
    return c
    // `near` and the hints are applied below without a new controller.
  }, [client, apiKey, debounceMs, minChars, limit])

  useEffect(() => {
    if (defaultValue) controller.setInput(defaultValue)
    return () => controller.destroy()
    // `defaultValue` is the initial text only (uncontrolled).
  }, [controller])
  useEffect(() => controller.setNear(near), [controller, near?.lat, near?.lon])
  useEffect(
    () => controller.setHints({ zip, city, state: stateHint }),
    [controller, zip, city, stateHint],
  )

  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  )
  const open = state.open && state.suggestions.length > 0
  const optionId = (i: number) => `${listId}-opt-${i}`

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      controller.move(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      controller.move(-1)
    } else if (e.key === 'Enter' && open && state.activeIndex >= 0) {
      e.preventDefault()
      controller.select()
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      controller.dismiss()
    }
  }

  return (
    <div
      className={className}
      style={unstyled ? undefined : styles.wrap}
      data-us-address="root"
    >
      <input
        type="text"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        {...inputProps}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={
          open && state.activeIndex >= 0
            ? optionId(state.activeIndex)
            : undefined
        }
        aria-busy={state.loading || undefined}
        value={state.input}
        onChange={(e) => controller.setInput(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          controller.dismiss()
          inputProps?.onBlur?.(e)
        }}
        style={
          unstyled
            ? inputProps?.style
            : { ...styles.input, ...inputProps?.style }
        }
        data-us-address="input"
      />
      <ul
        id={listId}
        role="listbox"
        hidden={!open}
        style={unstyled ? undefined : styles.list}
        data-us-address="list"
      >
        {open &&
          state.suggestions.map((s, i) => {
            const active = i === state.activeIndex
            return (
              <li
                key={`${s.formatted}-${i}`}
                id={optionId(i)}
                role="option"
                aria-selected={active}
                // mousedown, not click: it lands before the input's blur.
                onMouseDown={(e) => {
                  e.preventDefault()
                  controller.select(i)
                }}
                style={
                  unstyled
                    ? undefined
                    : active
                      ? { ...styles.item, ...styles.active }
                      : styles.item
                }
                data-us-address="option"
                data-active={active || undefined}
              >
                {renderSuggestion ? renderSuggestion(s, active) : s.formatted}
              </li>
            )
          })}
      </ul>
    </div>
  )
}
