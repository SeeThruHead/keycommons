import { Schema } from "effect"

export const Action = Schema.Literals(["settings", "palette", "help", "search", "home", "new", "sidebar"])

export type Action = typeof Action.Type

export const all: ReadonlyArray<Action> = Action.literals
