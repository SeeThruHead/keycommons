import { assert, describe, it } from "@effect/vitest"
import { Array, Effect, Option } from "effect"
import { isTyping } from "./Typing.ts"

const targetIn = (root: ParentNode): Option.Option<Element> =>
  Option.fromNullishOr(root.querySelector("#target")).pipe(
    Option.orElse(() =>
      Array.findFirst(Array.fromIterable(root.querySelectorAll("*")), (element) =>
        element.shadowRoot === null ? Option.none() : targetIn(element.shadowRoot)
      )
    )
  )

const typingIn = (html: string) =>
  Effect.callback<boolean>((resume) => {
    document.body.setHTMLUnsafe(html)
    document.addEventListener("keydown", (event) => resume(Effect.succeed(isTyping(event))), { once: true })
    Option.getOrElse(targetIn(document), () => document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: "/", bubbles: true, composed: true })
    )
  })

describe("Typing", () => {
  it.effect("counts text inputs, text areas, selects and editable regions", () =>
    Effect.gen(function* () {
      const typing = yield* Effect.forEach(
        [
          `<input id="target" type="text">`,
          `<input id="target" type="email">`,
          `<textarea id="target"></textarea>`,
          `<select id="target"></select>`,
          `<div id="target" contenteditable="true"></div>`,
          `<div id="target" role="combobox"></div>`
        ],
        typingIn
      )

      assert.deepStrictEqual(typing, [true, true, true, true, true, true])
    })
  )

  it.effect("does not count buttons, checkboxes or the page itself", () =>
    Effect.gen(function* () {
      const typing = yield* Effect.forEach(
        [`<button id="target">Go</button>`, `<input id="target" type="checkbox">`, `<p>nothing focused</p>`],
        typingIn
      )

      assert.deepStrictEqual(typing, [false, false, false])
    })
  )

  it.effect("sees through a shadow root to the field inside", () =>
    Effect.gen(function* () {
      const typing = yield* typingIn(
        `<div><template shadowrootmode="open"><input id="target" type="search"></template></div>`
      )

      assert.isTrue(typing)
    })
  )
})
