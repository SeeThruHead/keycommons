import { assert, describe, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import * as Chord from "./Chord.ts"

const decode = Schema.decodeUnknownResult(Chord.KeySequence)

const sequence = (text: string): Chord.KeySequence => Result.getOrThrow(decode(text))

describe("Chord.KeySequence", () => {
  it("accepts single keys, chords and sequences", () => {
    assert.isTrue(Result.isSuccess(decode("?")))
    assert.isTrue(Result.isSuccess(decode("Mod+K")))
    assert.isTrue(Result.isSuccess(decode("g s")))
    assert.isTrue(Result.isSuccess(decode("Ctrl+Shift+ArrowUp")))
    assert.isTrue(Result.isSuccess(decode("Ctrl++")))
    assert.isTrue(Result.isSuccess(decode("F12")))
  })

  it("refuses words that are not keys and modifiers that do not exist", () => {
    assert.isTrue(Result.isFailure(decode("settings")))
    assert.isTrue(Result.isFailure(decode("Hyper+K")))
    assert.isTrue(Result.isFailure(decode("")))
  })
})

describe("Chord.typed", () => {
  it("turns Mod into ⌘ on a Mac and Ctrl elsewhere", () => {
    assert.deepStrictEqual(Chord.typed("mac")(sequence("Mod+K")), [
      { key: "k", ctrl: false, meta: true, alt: false, shift: false }
    ])
    assert.deepStrictEqual(Chord.typed("other")(sequence("Mod+K")), [
      { key: "k", ctrl: true, meta: false, alt: false, shift: false }
    ])
  })

  it("types a letter in the case the browser reports for it", () => {
    assert.deepStrictEqual(Chord.typed("mac")(sequence("Mod+Shift+h")), [
      { key: "H", ctrl: false, meta: true, alt: false, shift: true }
    ])
    assert.deepStrictEqual(Chord.typed("mac")(sequence("Escape")), [
      { key: "Escape", ctrl: false, meta: false, alt: false, shift: false }
    ])
  })

  it("types each key of a sequence in order", () => {
    assert.deepStrictEqual(Chord.typed("other")(sequence("g s")), [
      { key: "g", ctrl: false, meta: false, alt: false, shift: false },
      { key: "s", ctrl: false, meta: false, alt: false, shift: false }
    ])
  })

  it("types a plus sign held with modifiers", () => {
    assert.deepStrictEqual(Chord.typed("other")(sequence("Ctrl+Shift++")), [
      { key: "+", ctrl: true, meta: false, alt: false, shift: true }
    ])
  })
})
