import { assert, describe, it } from "@effect/vitest"
import { Step, UrlPattern } from "@keycommons/catalogue"
import { Effect, Fiber, Layer, Queue, Schema } from "effect"
import { TestClock } from "effect/testing"
import * as Decide from "./Decide.ts"
import { Page, TargetNotFound } from "./Page.ts"
import * as Run from "./Run.ts"

class NativeStep extends Schema.TaggedError<NativeStep, { readonly brand: unique symbol }>()("NativeStep", {}) {}

const decisionFor = (step: typeof Step.Step.Encoded) =>
  Schema.decodeEffect(Step.Step)(step).pipe(
    Effect.filterOrFail(Decide.isRunnable, () => new NativeStep()),
    Effect.map((runnable): Decide.Decision => ({ action: "settings", step: runnable, groups: {} }))
  )

const runOn = (html: string, step: typeof Step.Step.Encoded) =>
  Effect.gen(function* () {
    document.body.setHTMLUnsafe(html)
    const decision = yield* decisionFor(step)

    yield* Run.run("mac", decision)
  }).pipe(Effect.provide(Page.layerFor(window)))

const recorded = Effect.fnUntraced(function* (type: string, label: (event: Event) => string) {
  const seen = yield* Queue.unbounded<string>()
  const listener = (event: Event) => Queue.offerUnsafe(seen, label(event))
  yield* Effect.acquireRelease(
    Effect.sync(() => document.addEventListener(type, listener)),
    () => Effect.sync(() => document.removeEventListener(type, listener))
  )
  return seen
})

const targetId = (event: Event): string => (event.target instanceof Element ? event.target.id : "")

const keyWithMeta = (event: Event): string => {
  if (!(event instanceof KeyboardEvent)) return ""
  return event.metaKey ? `meta+${event.key}` : event.key
}

const recordingPage = (visited: Queue.Queue<string>) =>
  Layer.succeed(
    Page,
    Page.of({
      url: Effect.succeed("https://github.com/topics"),
      find: () => Effect.fail(new TargetNotFound({ looksFor: "nothing" })),
      press: () => Effect.void,
      focus: () => Effect.void,
      type: () => Effect.void,
      go: (url) => Queue.offer(visited, url).pipe(Effect.asVoid)
    })
  )

describe("Run", () => {
  it.effect("fills named groups into a destination on the current origin", () =>
    Effect.gen(function* () {
      const pattern = yield* Schema.decodeEffect(UrlPattern.UrlPattern)("https://linear.app/:workspace/*")
      const to = yield* Schema.decodeEffect(Step.Destination)("/:workspace/settings")
      const groups = yield* Effect.fromOption(UrlPattern.exec("https://linear.app/acme/inbox")(pattern))

      assert.strictEqual(
        Run.destination(to, groups, "https://linear.app/acme/inbox"),
        "https://linear.app/acme/settings"
      )
    })
  )

  it.effect("clicks the element the step names", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const clicks = yield* recorded("click", targetId)

        yield* runOn(`<button id="gear">Settings</button>`, {
          do: "click",
          target: [{ by: "role", role: "button", name: "Settings" }]
        })
        const clicked = yield* Queue.clear(clicks)

        assert.deepStrictEqual(clicked, ["gear"])
      })
    )
  )

  it.effect("focuses the element the step names", () =>
    Effect.gen(function* () {
      yield* runOn(`<label for="q">Search</label><input id="q">`, {
        do: "focus",
        target: [{ by: "label", label: "Search" }]
      })

      assert.strictEqual(document.activeElement?.id, "q")
    })
  )

  it.effect("types the keys the step names, with the platform's modifier", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const keys = yield* recorded("keydown", keyWithMeta)

        yield* runOn(``, { do: "keys", keys: "Mod+K" })
        const typed = yield* Queue.clear(keys)

        assert.deepStrictEqual(typed, ["meta+k"])
      })
    )
  )

  it.effect("runs a sequence of steps in order", () =>
    Effect.gen(function* () {
      yield* runOn(`<button id="menu">Menu</button><input id="q" aria-label="Find">`, {
        do: "steps",
        steps: [
          { do: "click", target: [{ by: "role", role: "button", name: "Menu" }] },
          { do: "focus", target: [{ by: "label", label: "Find" }] }
        ]
      })

      assert.strictEqual(document.activeElement?.id, "q")
    })
  )

  it.effect("navigates through the page", () =>
    Effect.gen(function* () {
      const visited = yield* Queue.unbounded<string>()
      const decision = yield* decisionFor({ do: "navigate", to: "/settings/profile" })

      yield* Run.run("mac", decision).pipe(Effect.provide(recordingPage(visited)))
      const urls = yield* Queue.clear(visited)

      assert.deepStrictEqual(urls, ["https://github.com/settings/profile"])
    })
  )

  it.effect("fails with TargetNotFound when the element never appears", () =>
    Effect.gen(function* () {
      const running = yield* runOn(``, { do: "click", target: [{ by: "testid", testid: "gone" }] }).pipe(
        Effect.flip,
        Effect.forkChild
      )
      yield* TestClock.adjust("3 seconds")
      const error = yield* Fiber.join(running)

      assert.strictEqual(error.message, `nothing on the page matched the element with test id "gone"`)
    })
  )
})
