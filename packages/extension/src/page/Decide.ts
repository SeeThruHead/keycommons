import { Action, Catalogue, Chord, Standard, Step, UrlPattern } from "@keycommons/catalogue"
import { Option } from "effect"

export type Situation = {
  readonly platform: Chord.Platform
  readonly catalogue: Catalogue.Catalogue
  readonly url: string
  readonly pressed: Chord.Pressed
  readonly typing: boolean
  readonly characterKeys: boolean
}

export const isRunnable = Step.Step.isAnyOf(["navigate", "click", "focus", "keys", "steps"])

export type RunnableStep = Extract<Step.Step, { readonly do: "navigate" | "click" | "focus" | "keys" | "steps" }>

export type Decision = {
  readonly action: Action.Action
  readonly step: RunnableStep
  readonly groups: UrlPattern.Groups
}

const allowedHere =
  (situation: Situation) =>
  (action: Action.Action): boolean => {
    if (situation.typing && Standard.yieldsToTextFields(action)) return false
    return situation.characterKeys || !Standard.isCharacterAction(action)
  }

const decisionFor =
  (situation: Situation) =>
  (action: Action.Action): Option.Option<Decision> =>
    Option.flatMap(Catalogue.resolve(situation.catalogue, situation.url)(action), ({ step, groups }) =>
      isRunnable(step) ? Option.some({ action, step, groups }) : Option.none()
    )

export const decide = (situation: Situation): Option.Option<Decision> =>
  Standard.actionFor(situation.platform, situation.pressed).pipe(
    Option.filter(allowedHere(situation)),
    Option.flatMap(decisionFor(situation))
  )
