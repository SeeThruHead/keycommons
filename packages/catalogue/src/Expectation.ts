import { Schema } from "effect"
import * as Chord from "./Chord.ts"
import * as Target from "./Target.ts"
import * as UrlPattern from "./UrlPattern.ts"

const Text = Schema.NonEmptyString

export const Expectation = Schema.Union([
  Schema.Struct({ see: Schema.tag("navigation"), url: UrlPattern.UrlPattern }),
  Schema.Struct({ see: Schema.tag("heading"), name: Text }),
  Schema.Struct({ see: Schema.tag("dialog"), name: Text }),
  Schema.Struct({ see: Schema.tag("focus"), target: Target.Targets }),
  Schema.Struct({ see: Schema.tag("typed"), keys: Chord.KeySequence }),
  Schema.Struct({ see: Schema.tag("passthrough") })
]).pipe(Schema.toTaggedUnion("see"))

export type Expectation = typeof Expectation.Type

export const describe = Expectation.match({
  navigation: (expectation) => `the tab goes to ${expectation.url}`,
  heading: (expectation) => `a heading named "${expectation.name}" shows`,
  dialog: (expectation) => `a dialog named "${expectation.name}" opens`,
  focus: (expectation) => `${Target.describe(expectation.target[0])} has focus`,
  typed: (expectation) => `the page receives ${expectation.keys}`,
  passthrough: () => "the key reaches the page untouched"
})
