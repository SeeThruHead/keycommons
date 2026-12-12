import { Array, Option } from "effect"
import * as Action from "./Action.ts"
import * as Chord from "./Chord.ts"

export const chords: Readonly<Record<Action.Action, Chord.Chord>> = {
  settings: { mod: true, shift: false, alt: false, key: ",", code: "Comma" },
  palette: { mod: true, shift: false, alt: false, key: "k", code: "KeyK" },
  help: { mod: true, shift: false, alt: false, key: "/", code: "Slash" },
  search: { mod: false, shift: false, alt: false, key: "/", code: "Slash" },
  home: { mod: true, shift: true, alt: false, key: "h", code: "KeyH" },
  new: { mod: true, shift: false, alt: true, key: "n", code: "KeyN" },
  sidebar: { mod: true, shift: false, alt: false, key: "b", code: "KeyB" }
}

export const chordOf = (action: Action.Action): Chord.Chord => chords[action]

export const actionFor = (platform: Chord.Platform, pressed: Chord.Pressed): Option.Option<Action.Action> =>
  Array.findFirst(Action.all, (action) => Chord.matches(platform, pressed)(chordOf(action)))

export const isCharacterAction = (action: Action.Action): boolean => Chord.isCharacterChord(chordOf(action))

export const yieldsToTextFields = (action: Action.Action): boolean => isCharacterAction(action) || action === "sidebar"
