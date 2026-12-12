import { assert, describe, it } from "@effect/vitest"
import { Catalogue, type Chord } from "@keycommons/catalogue"
import { Option, Result, Schema } from "effect"
import * as Decide from "./Decide.ts"

const github = {
  id: "github",
  name: "GitHub",
  match: ["https://github.com/*"],
  revision: 1,
  login: "none",
  actions: {
    settings: { do: "navigate", to: "/settings/profile" },
    search: { do: "focus", target: [{ by: "label", label: "Search" }] },
    palette: { do: "native" }
  },
  tests: {
    settings: {
      from: "https://github.com/",
      expect: { see: "navigation", url: "https://github.com/settings/profile" }
    },
    search: { from: "https://github.com/", expect: { see: "focus", target: [{ by: "label", label: "Search" }] } },
    palette: { from: "https://github.com/", expect: { see: "passthrough" } }
  }
}

const catalogue = Result.getOrThrow(
  Schema.decodeUnknownResult(Catalogue.Catalogue)({ format: 1, apps: [github], broken: [] })
)

const noKeys: Chord.Pressed = { key: "", code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }

const situation = (pressed: Partial<Chord.Pressed>, overrides: Partial<Decide.Situation> = {}): Decide.Situation => ({
  platform: "mac",
  catalogue,
  url: "https://github.com/topics",
  pressed: { ...noKeys, ...pressed },
  typing: false,
  characterKeys: true,
  ...overrides
})

const actionDecided = (input: Decide.Situation): string =>
  Option.match(Decide.decide(input), { onNone: () => "nothing", onSome: (decision) => decision.action })

describe("Decide", () => {
  it("runs the app's mapping for a standard chord", () => {
    assert.strictEqual(actionDecided(situation({ key: ",", code: "Comma", metaKey: true })), "settings")
  })

  it("does nothing on a site with no mapping", () => {
    assert.strictEqual(
      actionDecided(situation({ key: ",", code: "Comma", metaKey: true }, { url: "https://example.com/" })),
      "nothing"
    )
  })

  it("leaves native shortcuts to the app", () => {
    assert.strictEqual(actionDecided(situation({ key: "k", code: "KeyK", metaKey: true })), "nothing")
  })

  it("ignores keys that are not a standard chord", () => {
    assert.strictEqual(actionDecided(situation({ key: "j", code: "KeyJ" })), "nothing")
  })

  it("lets a plain / reach a text field the person is typing in", () => {
    assert.strictEqual(actionDecided(situation({ key: "/", code: "Slash" }, { typing: true })), "nothing")
  })

  it("still opens settings while the person is typing", () => {
    assert.strictEqual(
      actionDecided(situation({ key: ",", code: "Comma", metaKey: true }, { typing: true })),
      "settings"
    )
  })

  it("skips single character keys when the person turned them off", () => {
    assert.strictEqual(actionDecided(situation({ key: "/", code: "Slash" }, { characterKeys: false })), "nothing")
  })

  it("runs single character keys by default", () => {
    assert.strictEqual(actionDecided(situation({ key: "/", code: "Slash" })), "search")
  })
})
