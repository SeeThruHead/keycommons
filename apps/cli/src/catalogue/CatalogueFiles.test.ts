import { BunServices } from "@effect/platform-bun"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Path } from "effect"
import { CatalogueFiles } from "./CatalogueFiles.ts"

const services = CatalogueFiles.layer.pipe(Layer.provideMerge(BunServices.layer))

const repoCatalogue = new URL("../../../../catalogue", import.meta.url).pathname

const app = (id: string) => `id: ${id}
name: Example
match: ["https://example.com/*"]
revision: 1
login: none
actions:
  settings: { do: navigate, to: /settings }
tests:
  settings:
    from: https://example.com/
    expect: { see: navigation, url: https://example.com/settings }
`

const catalogueWith = Effect.fnUntraced(function* (files: Readonly<Record<string, string>>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped()
  yield* fs.makeDirectory(path.join(directory, "apps"))
  yield* Effect.forEach(Object.entries(files), ([name, text]) => fs.writeFileString(path.join(directory, name), text))

  return directory
})

describe("CatalogueFiles", () => {
  it.effect("loads the catalogue in this repo", () =>
    Effect.gen(function* () {
      const files = yield* CatalogueFiles
      const catalogue = yield* files.load(repoCatalogue)

      assert.isAbove(catalogue.apps.length, 0)
    }).pipe(Effect.provide(services))
  )

  it.effect("reads the broken list next to the apps", () =>
    Effect.gen(function* () {
      const files = yield* CatalogueFiles
      const directory = yield* catalogueWith({
        "apps/example.yaml": app("example"),
        "broken.yaml": `- { app: example, action: settings, since: "2026-12-01" }\n`
      })
      const catalogue = yield* files.load(directory)

      assert.deepStrictEqual(
        catalogue.broken.map((entry) => entry.app),
        ["example"]
      )
    }).pipe(Effect.scoped, Effect.provide(services))
  )

  it.effect("refuses an app whose id is not its file name", () =>
    Effect.gen(function* () {
      const files = yield* CatalogueFiles
      const directory = yield* catalogueWith({ "apps/example.yaml": app("other") })
      const error = yield* files.load(directory).pipe(Effect.flip)

      assert.strictEqual(error._tag, "CatalogueInvalid")
      assert.include(error.message, `example.yaml declares id "other"`)
    }).pipe(Effect.scoped, Effect.provide(services))
  )

  it.effect("reports a mapping the schema rejects", () =>
    Effect.gen(function* () {
      const files = yield* CatalogueFiles
      const directory = yield* catalogueWith({ "apps/example.yaml": `id: example\nname: Example\n` })
      const error = yield* files.load(directory).pipe(Effect.flip)

      assert.strictEqual(error._tag, "CatalogueInvalid")
    }).pipe(Effect.scoped, Effect.provide(services))
  )

  it.effect("reports a folder with no apps in it as unreadable", () =>
    Effect.gen(function* () {
      const files = yield* CatalogueFiles
      const fs = yield* FileSystem.FileSystem
      const directory = yield* fs.makeTempDirectoryScoped()
      const error = yield* files.load(directory).pipe(Effect.flip)

      assert.strictEqual(error._tag, "CatalogueUnreadable")
    }).pipe(Effect.scoped, Effect.provide(services))
  )

  it.effect("reports yaml that does not parse as unreadable", () =>
    Effect.gen(function* () {
      const files = yield* CatalogueFiles
      const directory = yield* catalogueWith({ "apps/example.yaml": `id: [unclosed\n` })
      const error = yield* files.load(directory).pipe(Effect.flip)

      assert.strictEqual(error.message, `cannot read ${directory}/apps/example.yaml`)
    }).pipe(Effect.scoped, Effect.provide(services))
  )
})
