import { Chord, Target } from "@keycommons/catalogue"
import { Context, Effect, Layer, Schedule, Schema, String as Str } from "effect"
import * as Find from "./Find.ts"

export class TargetNotFound extends Schema.TaggedError<TargetNotFound, { readonly brand: unique symbol }>()(
  "TargetNotFound",
  {
    looksFor: Schema.String
  }
) {
  override get message() {
    return `nothing on the page matched ${this.looksFor}`
  }
}

const punctuationCodes: Readonly<Record<string, string>> = {
  "/": "Slash",
  "?": "Slash",
  ",": "Comma",
  ".": "Period",
  ";": "Semicolon",
  "[": "BracketLeft",
  "]": "BracketRight",
  "-": "Minus",
  "=": "Equal",
  " ": "Space"
}

const codeOf = (key: string): string => {
  if (/^[a-z]$/i.test(key)) return `Key${Str.toUpperCase(key)}`
  if (/^\d$/.test(key)) return `Digit${key}`
  return punctuationCodes[key] ?? key
}

const keyboardInit = (typed: Chord.Typed): KeyboardEventInit => ({
  key: typed.key,
  code: codeOf(typed.key),
  ctrlKey: typed.ctrl,
  metaKey: typed.meta,
  altKey: typed.alt,
  shiftKey: typed.shift,
  bubbles: true,
  cancelable: true,
  composed: true
})

const pointerSequence = ["pointerdown", "mousedown", "pointerup", "mouseup"] as const

const mouseInit: MouseEventInit = { bubbles: true, cancelable: true, composed: true, button: 0 }

const eventFor = (type: (typeof pointerSequence)[number]): Event =>
  Str.startsWith("pointer")(type) ? new PointerEvent(type, mouseInit) : new MouseEvent(type, mouseInit)

const pressElement = (element: Element): void => {
  pointerSequence.forEach((type) => element.dispatchEvent(eventFor(type)))
  if (element instanceof HTMLElement) element.click()
}

const typeInto =
  (document: Document) =>
  (typed: Chord.Typed): void => {
    const receiver = document.activeElement ?? document.body
    receiver.dispatchEvent(new KeyboardEvent("keydown", keyboardInit(typed)))
    receiver.dispatchEvent(new KeyboardEvent("keyup", keyboardInit(typed)))
  }

const focusElement = (element: Element): void => {
  if (element instanceof HTMLElement) element.focus()
}

const waitForTarget = { schedule: Schedule.spaced("100 millis"), times: 30 }

export class Page extends Context.Service<
  Page,
  {
    readonly url: Effect.Effect<string>
    readonly find: (targets: Target.Targets) => Effect.Effect<Element, TargetNotFound>
    readonly press: (element: Element) => Effect.Effect<void>
    readonly focus: (element: Element) => Effect.Effect<void>
    readonly type: (typed: Chord.Typed) => Effect.Effect<void>
    readonly go: (url: string) => Effect.Effect<void>
  }
>()("keycommons/extension/page/Page") {
  static readonly layerFor = (window: Window) =>
    Layer.succeed(
      Page,
      Page.of({
        url: Effect.sync(() => window.location.href),
        find: (targets) =>
          Effect.suspend(() => Effect.fromOption(Find.find(window.document)(targets))).pipe(
            Effect.mapError(() => new TargetNotFound({ looksFor: Target.describe(targets[0]) })),
            Effect.retry(waitForTarget),
            Effect.withSpan("Page.find")
          ),
        press: (element) => Effect.sync(() => pressElement(element)),
        focus: (element) => Effect.sync(() => focusElement(element)),
        type: (typed) => Effect.sync(() => typeInto(window.document)(typed)),
        go: (url) => Effect.sync(() => window.location.assign(url))
      })
    )
}
