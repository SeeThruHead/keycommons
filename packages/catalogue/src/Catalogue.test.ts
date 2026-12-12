import { assert, describe, it } from "@effect/vitest"
import { Effect, Option, Result, Schema } from "effect"
import * as Catalogue from "./Catalogue.ts"
import * as Step from "./Step.ts"
import * as UrlPattern from "./UrlPattern.ts"

const unreachable = {
  native: () => "",
  click: () => "",
  focus: () => "",
  keys: () => "",
  steps: () => ""
}

const github = {
  id: "github",
  name: "GitHub",
  match: ["https://github.com/*"],
  revision: 1,
  login: "required",
  actions: {
    settings: { do: "navigate", to: "/settings/profile" },
    palette: { do: "native" }
  },
  tests: {
    settings: {
      from: "https://github.com/",
      expect: { see: "navigation", url: "https://github.com/settings/profile" }
    },
    palette: { from: "https://github.com/", expect: { see: "passthrough" } }
  }
}

const linear = {
  id: "linear",
  name: "Linear",
  match: ["https://linear.app/:workspace/*"],
  revision: 3,
  login: "required",
  actions: { settings: { do: "navigate", to: "/:workspace/settings" } },
  tests: {
    settings: {
      from: "https://linear.app/acme/inbox",
      expect: { see: "navigation", url: "https://linear.app/acme/settings" }
    }
  }
}

const decode = Schema.decodeUnknownResult(Catalogue.Catalogue)

const catalogue = (input: unknown): Catalogue.Catalogue => Result.getOrThrow(decode(input))

const failure = (input: unknown): string =>
  Result.match(decode(input), { onSuccess: () => "decoded", onFailure: (error) => error.message })

const valid = { format: 1, apps: [github, linear], broken: [] }

describe("Catalogue decoding", () => {
  it("accepts apps whose every action has a test that starts on the app", () => {
    assert.strictEqual(catalogue(valid).apps.length, 2)
  })

  it("refuses an action without a test", () => {
    assert.include(
      failure({ ...valid, apps: [{ ...github, tests: { palette: github.tests.palette } }] }),
      "settings has no test"
    )
  })

  it("refuses a test for an action that does not exist", () => {
    assert.include(
      failure({ ...valid, apps: [{ ...github, actions: { settings: github.actions.settings } }] }),
      "palette has a test but no action"
    )
  })

  it("refuses a test that starts on another site", () => {
    const elsewhere = { ...github.tests.settings, from: "https://gitlab.com/" }

    assert.include(
      failure({ ...valid, apps: [{ ...github, tests: { ...github.tests, settings: elsewhere } }] }),
      "is not matched by this app"
    )
  })

  it("refuses two apps with the same id or the same match pattern", () => {
    assert.include(failure({ ...valid, apps: [github, { ...linear, id: "github" }] }), "two apps have the id github")
    assert.include(
      failure({
        ...valid,
        apps: [github, { ...linear, match: github.match, tests: github.tests, actions: github.actions }]
      }),
      "two apps match"
    )
  })

  it("refuses a broken entry for a mapping that does not exist", () => {
    assert.include(
      failure({ ...valid, broken: [{ app: "github", action: "help", since: "2026-12-12" }] }),
      "github has no help mapping"
    )
  })

  it("refuses a match pattern that is not a URL pattern", () => {
    assert.include(
      failure({ ...valid, apps: [{ ...github, match: ["https://github.com/(unclosed"] }] }),
      "is not a URL pattern"
    )
  })

  it("refuses a destination that is neither a path nor an https URL", () => {
    assert.include(
      failure({
        ...valid,
        apps: [{ ...github, actions: { ...github.actions, settings: { do: "navigate", to: "javascript:alert(1)" } } }]
      }),
      "a destination is a path"
    )
  })
})

describe("Catalogue.resolve", () => {
  it("finds the step for an action on a page the app matches, with the URL's named parts", () => {
    const resolution = Option.getOrThrow(
      Catalogue.resolve(catalogue(valid), "https://linear.app/acme/inbox")("settings")
    )

    assert.deepStrictEqual(
      Step.Step.match(resolution.step, { navigate: (step) => step.to, ...unreachable }),
      "/:workspace/settings"
    )
    assert.deepStrictEqual(resolution.groups, { workspace: "acme" })
  })

  it("finds nothing on a site no app matches", () => {
    assert.deepStrictEqual(Catalogue.resolve(catalogue(valid), "https://example.com/")("settings"), Option.none())
  })

  it("finds nothing for an action the app does not map", () => {
    assert.deepStrictEqual(Catalogue.resolve(catalogue(valid), "https://github.com/")("help"), Option.none())
  })

  it("finds nothing for a mapping marked broken, so a stale mapping never clicks the wrong thing", () => {
    const withBroken = catalogue({ ...valid, broken: [{ app: "github", action: "settings", since: "2026-12-12" }] })

    assert.deepStrictEqual(Catalogue.resolve(withBroken, "https://github.com/")("settings"), Option.none())
    assert.isTrue(Option.isSome(Catalogue.resolve(withBroken, "https://github.com/")("palette")))
  })
})

describe("UrlPattern.fill", () => {
  it("puts named parts of the current URL into a destination", () => {
    assert.strictEqual(UrlPattern.fill("/:workspace/settings", { workspace: "acme" }), "/acme/settings")
  })

  it("leaves a placeholder it has no value for, and leaves https: alone", () => {
    assert.strictEqual(UrlPattern.fill("https://x.test/:team/:missing", { team: "a" }), "https://x.test/a/:missing")
  })
})

describe("Catalogue JSON", () => {
  it.effect("round-trips a catalogue through JSON", () =>
    Effect.gen(function* () {
      const decoded = catalogue(valid)
      const encoded = yield* Schema.encodeEffect(Catalogue.CatalogueJson)(decoded)

      const roundTripped = yield* Schema.decodeEffect(Catalogue.CatalogueJson)(encoded)

      assert.deepStrictEqual(roundTripped, decoded)
    })
  )
})
