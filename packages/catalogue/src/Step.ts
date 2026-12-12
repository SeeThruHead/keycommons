import { Schema } from "effect"
import * as Chord from "./Chord.ts"
import * as Target from "./Target.ts"

export const Destination = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(/^(\/|https:\/\/)\S*$/, { message: "a destination is a path starting with / or an https:// URL" })
  ),
  Schema.brand("Destination")
)

export type Destination = typeof Destination.Type

const Navigate = Schema.Struct({ do: Schema.tag("navigate"), to: Destination })

const Click = Schema.Struct({ do: Schema.tag("click"), target: Target.Targets })

const Focus = Schema.Struct({ do: Schema.tag("focus"), target: Target.Targets })

const Keys = Schema.Struct({ do: Schema.tag("keys"), keys: Chord.KeySequence })

export const SimpleStep = Schema.Union([Navigate, Click, Focus, Keys]).pipe(Schema.toTaggedUnion("do"))

export type SimpleStep = typeof SimpleStep.Type

export const Step = Schema.Union([
  Schema.Struct({ do: Schema.tag("native") }),
  Navigate,
  Click,
  Focus,
  Keys,
  Schema.Struct({ do: Schema.tag("steps"), steps: Schema.NonEmptyArray(SimpleStep) })
]).pipe(Schema.toTaggedUnion("do"))

export type Step = typeof Step.Type
