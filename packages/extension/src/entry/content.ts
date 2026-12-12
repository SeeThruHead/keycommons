import { Catalogue } from "@keycommons/catalogue"
import { Effect, Layer, Option, Ref, Schema } from "effect"
import * as Decide from "../page/Decide.ts"
import * as Keyboard from "../page/Keyboard.ts"
import { Page } from "../page/Page.ts"
import * as Platform from "../page/Platform.ts"
import * as Run from "../page/Run.ts"
import * as Settings from "../page/Settings.ts"
import * as Typing from "../page/Typing.ts"

declare const KEYCOMMONS_CATALOGUE: string

const main = Effect.gen(function* () {
  const catalogue = yield* Schema.decodeEffect(Catalogue.CatalogueJson)(KEYCOMMONS_CATALOGUE).pipe(Effect.orDie)
  const settings = yield* Ref.make(Settings.defaults)
  yield* Settings.load.pipe(
    Effect.flatMap((loaded) => Ref.set(settings, loaded)),
    Effect.forkScoped
  )
  const platform = Platform.of(window.navigator)
  const context = yield* Effect.context<Page>()
  const runInBackground = Effect.runForkWith(context)

  const situationOf = (event: KeyboardEvent): Decide.Situation => ({
    platform,
    catalogue,
    url: window.location.href,
    pressed: Keyboard.pressedOf(event),
    typing: Typing.isTyping(event),
    characterKeys: Ref.getUnsafe(settings).characterKeys
  })

  const onKeyDown = (event: KeyboardEvent) =>
    Option.match(Decide.decide(situationOf(event)), {
      onNone: () => undefined,
      onSome: (decision) => {
        Keyboard.claim(event)
        runInBackground(Run.run(platform, decision).pipe(Effect.catch(Effect.logWarning)))
      }
    })

  yield* Keyboard.listen(window, onKeyDown)
  return yield* Effect.never
})

Effect.runFork(main.pipe(Effect.scoped, Effect.provide(Layer.fresh(Page.layerFor(window)))))
