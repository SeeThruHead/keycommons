import { Chord, Step, UrlPattern } from "@keycommons/catalogue"
import { Effect } from "effect"
import type * as Decide from "./Decide.ts"
import { Page } from "./Page.ts"

export const destination = (to: Step.Destination, groups: UrlPattern.Groups, current: string): string =>
  new URL(UrlPattern.fill(to, groups), current).href

type Simple<Do extends Step.SimpleStep["do"]> = Extract<Step.SimpleStep, { readonly do: Do }>

const simpleStep = (platform: Chord.Platform, groups: UrlPattern.Groups) =>
  Step.SimpleStep.match({
    navigate: Effect.fnUntraced(function* (step: Simple<"navigate">) {
      const page = yield* Page
      const current = yield* page.url

      yield* page.go(destination(step.to, groups, current))
    }),
    click: Effect.fnUntraced(function* (step: Simple<"click">) {
      const page = yield* Page
      const element = yield* page.find(step.target)

      yield* page.press(element)
    }),
    focus: Effect.fnUntraced(function* (step: Simple<"focus">) {
      const page = yield* Page
      const element = yield* page.find(step.target)

      yield* page.focus(element)
    }),
    keys: Effect.fnUntraced(function* (step: Simple<"keys">) {
      const page = yield* Page

      yield* Effect.forEach(Chord.typed(platform)(step.keys), page.type, { discard: true })
    })
  })

export const run = Effect.fn("Run.run")(function* (platform: Chord.Platform, decision: Decide.Decision) {
  yield* Effect.annotateCurrentSpan({ "keycommons.action": decision.action, "keycommons.step": decision.step.do })
  const runSimple = simpleStep(platform, decision.groups)

  yield* Step.Step.match(decision.step, {
    navigate: runSimple,
    click: runSimple,
    focus: runSimple,
    keys: runSimple,
    steps: (step) => Effect.forEach(step.steps, runSimple, { discard: true }),
    native: () => Effect.void
  })
})
