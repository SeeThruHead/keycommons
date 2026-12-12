import { assert, describe, it } from "@effect/vitest"
import type { Target } from "@keycommons/catalogue"
import { Option } from "effect"
import * as Find from "./Find.ts"

const foundIdOn = (html: string, targets: Target.Targets): string => {
  document.body.setHTMLUnsafe(html)
  return Option.match(Find.find(document)(targets), { onNone: () => "nothing", onSome: (element) => element.id })
}

describe("Find", () => {
  it("finds a link by its role and accessible name", () => {
    assert.strictEqual(
      foundIdOn(`<a id="settings" href="/settings">  Settings </a><a href="/help">Help</a>`, [
        { by: "role", role: "link", name: "settings" }
      ]),
      "settings"
    )
  })

  it("finds a button named by aria-label", () => {
    assert.strictEqual(
      foundIdOn(`<button id="menu" aria-label="Open menu"><svg></svg></button>`, [
        { by: "role", role: "button", name: "Open menu" }
      ]),
      "menu"
    )
  })

  it("finds an element with a role that has no special selector", () => {
    assert.strictEqual(
      foundIdOn(`<div id="tree" role="tree" aria-label="Files"></div>`, [{ by: "role", role: "tree", name: "Files" }]),
      "tree"
    )
  })

  it("finds a field by its label", () => {
    assert.strictEqual(
      foundIdOn(`<label for="q">Search</label><input id="q" type="search">`, [{ by: "label", label: "Search" }]),
      "q"
    )
  })

  it("finds the innermost element holding the text", () => {
    assert.strictEqual(
      foundIdOn(`<div><span id="text">Open settings</span></div>`, [{ by: "text", text: "open settings" }]),
      "text"
    )
  })

  it("finds by test id and by css", () => {
    const page = `<div id="a" data-testid="nav-settings"></div><div id="b" class="gear"></div>`
    assert.strictEqual(foundIdOn(page, [{ by: "testid", testid: "nav-settings" }]), "a")
    assert.strictEqual(foundIdOn(page, [{ by: "css", css: ".gear" }]), "b")
  })

  it("finds nothing for a css selector that does not parse", () => {
    assert.strictEqual(foundIdOn(`<div class="gear"></div>`, [{ by: "css", css: "::nope((" }]), "nothing")
  })

  it("looks inside open shadow roots", () => {
    assert.strictEqual(
      foundIdOn(`<div><template shadowrootmode="open"><button id="inner">Settings</button></template></div>`, [
        { by: "role", role: "button", name: "Settings" }
      ]),
      "inner"
    )
  })

  it("skips hidden elements", () => {
    assert.strictEqual(
      foundIdOn(`<a id="hidden" href="/s" hidden>Settings</a><a id="shown" href="/s">Settings</a>`, [
        { by: "role", role: "link", name: "Settings" }
      ]),
      "shown"
    )
  })

  it("refuses to guess when two elements match", () => {
    assert.strictEqual(
      foundIdOn(`<a href="/a">Settings</a><a href="/b">Settings</a>`, [{ by: "role", role: "link", name: "Settings" }]),
      "nothing"
    )
  })

  it("falls back to the next target when the first finds nothing", () => {
    assert.strictEqual(
      foundIdOn(`<div id="gear" class="gear"></div>`, [
        { by: "role", role: "link", name: "Settings" },
        { by: "css", css: ".gear" }
      ]),
      "gear"
    )
  })
})
