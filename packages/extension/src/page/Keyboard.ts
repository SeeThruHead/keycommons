import type { Chord } from "@keycommons/catalogue"
import { Effect } from "effect"

export const pressedOf = (event: KeyboardEvent): Chord.Pressed => ({
  key: event.key,
  code: event.code,
  ctrlKey: event.ctrlKey,
  metaKey: event.metaKey,
  altKey: event.altKey,
  shiftKey: event.shiftKey
})

export const claim = (event: KeyboardEvent): void => {
  event.preventDefault()
  event.stopImmediatePropagation()
}

const fromThePerson =
  (onKeyDown: (event: KeyboardEvent) => void) =>
  (event: KeyboardEvent): void =>
    event.isTrusted ? onKeyDown(event) : undefined

export const listen = (window: Window, onKeyDown: (event: KeyboardEvent) => void) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const listener = fromThePerson(onKeyDown)
      window.addEventListener("keydown", listener, { capture: true })
      return listener
    }),
    (listener) => Effect.sync(() => window.removeEventListener("keydown", listener, { capture: true }))
  )
