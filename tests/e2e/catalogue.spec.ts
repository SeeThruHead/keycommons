import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { Action, App, Catalogue, Chord, Expectation, Standard, Target, UrlPattern } from "@keycommons/catalogue"
import type { Page, Route } from "@playwright/test"
import { Array, Option, Schema } from "effect"
import { expect, keysTypedByTheExtension, standIn, test, untouchedKeys } from "./fixtures.ts"

const repoRoot = resolve(import.meta.dirname, "../..")

const catalogue = await Schema.decodePromise(Catalogue.CatalogueJson)(
  readFileSync(resolve(import.meta.dirname, ".extension/catalogue.json"), "utf8")
)

const platform: Chord.Platform = process.platform === "darwin" ? "mac" : "other"

const pressFor = (chord: Chord.Chord): string =>
  [
    ...(chord.mod ? ["ControlOrMeta"] : []),
    ...(chord.alt ? ["Alt"] : []),
    ...(chord.shift ? ["Shift"] : []),
    chord.code
  ].join("+")

const fixtureHtml = (fixture: string): string => readFileSync(resolve(repoRoot, "catalogue/fixtures", fixture), "utf8")

const recordedStart = (appTest: App.Test, url: string): Option.Option<string> =>
  url === appTest.from ? Option.fromUndefinedOr(appTest.fixture) : Option.none()

const serveStandIns = (appTest: App.Test) => (route: Route) => {
  const request = route.request()
  if (request.resourceType() !== "document") return route.fulfill({ status: 204 })
  const body = Option.match(recordedStart(appTest, request.url()), {
    onNone: () => standIn("<main>Stand-in page</main>"),
    onSome: fixtureHtml
  })

  return route.fulfill({ status: 200, contentType: "text/html", body })
}

const focusedMatches = (page: Page) =>
  Target.Target.match({
    role: (target) => expect(page.locator(":focus")).toHaveAccessibleName(target.name, { ignoreCase: true }),
    label: (target) => expect(page.getByLabel(target.label, { exact: true })).toBeFocused(),
    text: (target) => expect(page.getByText(target.text, { exact: true })).toBeFocused(),
    testid: (target) => expect(page.getByTestId(target.testid)).toBeFocused(),
    css: (target) => expect(page.locator(target.css)).toBeFocused()
  })

const typedKeys = (keys: Chord.KeySequence): ReadonlyArray<string> =>
  Array.map(Chord.typed(platform)(keys), (typed) => typed.key)

const needsFixture = Expectation.Expectation.isAnyOf(["heading", "dialog", "focus"])

const verify = (page: Page, chord: Chord.Chord) =>
  Expectation.Expectation.match({
    navigation: (expectation) => page.waitForURL((url) => UrlPattern.test(url.href)(expectation.url)),
    heading: (expectation) => expect(page.getByRole("heading", { name: expectation.name })).toBeVisible(),
    dialog: (expectation) => expect(page.getByRole("dialog", { name: expectation.name })).toBeVisible(),
    focus: (expectation) => focusedMatches(page)(expectation.target[0]),
    typed: (expectation) => expect.poll(() => keysTypedByTheExtension(page)).toEqual(typedKeys(expectation.keys)),
    passthrough: () => expect.poll(() => untouchedKeys(page)).toContain(chord.key)
  })

const testsOf = (app: App.App): ReadonlyArray<readonly [Action.Action, App.Test]> =>
  Array.flatMap(App.actionsOf(app), (action) =>
    Option.match(App.testOf(action)(app), { onNone: () => [], onSome: (appTest) => [[action, appTest] as const] })
  )

Array.forEach(catalogue.apps, (app) =>
  test.describe(app.name, () =>
    Array.forEach(testsOf(app), ([action, appTest]) =>
      test(`${action}: ${Expectation.describe(appTest.expect)}`, async ({ context, page }) => {
        test.skip(needsFixture(appTest.expect) && appTest.fixture === undefined, "needs a recorded fixture")
        const chord = Standard.chordOf(action)
        await context.route("**/*", serveStandIns(appTest))

        await page.goto(appTest.from)
        await page.keyboard.press(pressFor(chord))

        await verify(page, chord)(appTest.expect)
      })
    )
  )
)
