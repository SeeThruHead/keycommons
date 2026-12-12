import { Schema } from "effect"

const Text = Schema.NonEmptyString

export const Target = Schema.Union([
  Schema.Struct({ by: Schema.tag("role"), role: Text, name: Text }),
  Schema.Struct({ by: Schema.tag("label"), label: Text }),
  Schema.Struct({ by: Schema.tag("text"), text: Text }),
  Schema.Struct({ by: Schema.tag("testid"), testid: Text }),
  Schema.Struct({ by: Schema.tag("css"), css: Text })
]).pipe(Schema.toTaggedUnion("by"))

export type Target = typeof Target.Type

export const Targets = Schema.NonEmptyArray(Target)

export type Targets = typeof Targets.Type

export const describe = Target.match({
  role: (target) => `the ${target.role} named "${target.name}"`,
  label: (target) => `the field labelled "${target.label}"`,
  text: (target) => `the element reading "${target.text}"`,
  testid: (target) => `the element with test id "${target.testid}"`,
  css: (target) => `the element matching ${target.css}`
})
