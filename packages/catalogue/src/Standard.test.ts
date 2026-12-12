import { assert, describe, it } from "@effect/vitest"
import { Option, String as Str } from "effect"
import * as Action from "./Action.ts"
import * as Chord from "./Chord.ts"
import * as Standard from "./Standard.ts"

const released: Chord.Pressed = { key: "", code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }

const press = (platform: Chord.Platform, chord: Chord.Chord): Chord.Pressed => ({
  ...released,
  key: chord.shift ? Str.toUpperCase(chord.key) : chord.key,
  code: chord.code,
  ctrlKey: chord.mod && platform === "other",
  metaKey: chord.mod && platform === "mac",
  altKey: chord.alt,
  shiftKey: chord.shift
})

describe("Standard.actionFor", () => {
  it.prop(
    "pressing an action's own chord gives back that action, on every platform",
    [Action.Action, Chord.Platform],
    ([action, platform]) => {
      assert.deepStrictEqual(
        Standard.actionFor(platform, press(platform, Standard.chordOf(action))),
        Option.some(action)
      )
    }
  )

  it("reads ⌘, as settings on a Mac and Ctrl+, as settings elsewhere", () => {
    assert.deepStrictEqual(
      Standard.actionFor("mac", { ...released, key: ",", code: "Comma", metaKey: true }),
      Option.some("settings")
    )
    assert.deepStrictEqual(
      Standard.actionFor("other", { ...released, key: ",", code: "Comma", ctrlKey: true }),
      Option.some("settings")
    )
  })

  it("ignores Ctrl+, on a Mac and ⌘, elsewhere, which are not the platform's settings key", () => {
    assert.deepStrictEqual(
      Standard.actionFor("mac", { ...released, key: ",", code: "Comma", ctrlKey: true }),
      Option.none()
    )
    assert.deepStrictEqual(
      Standard.actionFor("other", { ...released, key: ",", code: "Comma", metaKey: true }),
      Option.none()
    )
  })

  it("ignores a chord with both Ctrl and ⌘ held", () => {
    assert.deepStrictEqual(
      Standard.actionFor("mac", { ...released, key: ",", code: "Comma", metaKey: true, ctrlKey: true }),
      Option.none()
    )
  })

  it("finds new item by the physical key when ⌥ turns N into a dead key on a Mac", () => {
    assert.deepStrictEqual(
      Standard.actionFor("mac", { ...released, key: "Dead", code: "KeyN", metaKey: true, altKey: true }),
      Option.some("new")
    )
  })

  it("finds settings by the character on a layout where comma sits on another key", () => {
    assert.deepStrictEqual(
      Standard.actionFor("other", { ...released, key: ",", code: "KeyM", ctrlKey: true }),
      Option.some("settings")
    )
  })

  it("takes / for search even where typing / needs Shift, and leaves ? alone", () => {
    assert.deepStrictEqual(
      Standard.actionFor("other", { ...released, key: "/", code: "Digit7", shiftKey: true }),
      Option.some("search")
    )
    assert.deepStrictEqual(
      Standard.actionFor("other", { ...released, key: "?", code: "Slash", shiftKey: true }),
      Option.none()
    )
  })

  it("does not read Mod+Shift+, as settings", () => {
    assert.deepStrictEqual(
      Standard.actionFor("mac", { ...released, key: "<", code: "Comma", metaKey: true, shiftKey: true }),
      Option.none()
    )
  })

  it("leaves plain letters to the page", () => {
    assert.deepStrictEqual(Standard.actionFor("mac", { ...released, key: "k", code: "KeyK" }), Option.none())
  })
})

describe("Standard.yieldsToTextFields", () => {
  it("gives way inside text fields only for keys that type or format text", () => {
    assert.deepStrictEqual(Action.all.filter(Standard.yieldsToTextFields), ["search", "sidebar"])
  })
})

describe("Chord.label", () => {
  it("writes chords the way each platform shows them", () => {
    assert.strictEqual(Chord.label("mac")(Standard.chordOf("home")), "⌘⇧H")
    assert.strictEqual(Chord.label("other")(Standard.chordOf("new")), "Ctrl+Alt+N")
    assert.strictEqual(Chord.label("other")(Standard.chordOf("search")), "/")
  })
})
