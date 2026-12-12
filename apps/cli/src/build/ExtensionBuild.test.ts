import { BunServices } from "@effect/platform-bun"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Path, Schema } from "effect"
import { CatalogueFiles } from "../catalogue/CatalogueFiles.ts"
import { ExtensionBuild, idOfKey } from "./ExtensionBuild.ts"

const services = Layer.mergeAll(CatalogueFiles.layer, ExtensionBuild.layer).pipe(Layer.provideMerge(BunServices.layer))

const repoCatalogue = new URL("../../../../catalogue", import.meta.url).pathname

const Manifest = Schema.fromJsonString(
  Schema.Struct({ manifest_version: Schema.Literal(3), key: Schema.String, version: Schema.String })
)

const builtInto = Effect.fnUntraced(function* (out: string) {
  const files = yield* CatalogueFiles
  const extension = yield* ExtensionBuild
  const catalogue = yield* files.load(repoCatalogue)

  return yield* extension.build({ catalogue, out })
})

describe("ExtensionBuild", () => {
  it.effect("derives Chrome's extension id from the public key", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const publicKey = yield* fs.readFileString(
        new URL("../../../../packages/extension/static/public-key.txt", import.meta.url).pathname
      )
      const id = yield* idOfKey(publicKey)

      assert.strictEqual(id, "kjimaichfblencjmljojnejjgijicbad")
    }).pipe(Effect.provide(services))
  )

  it.effect("refuses a public key that is not base64", () =>
    Effect.gen(function* () {
      const error = yield* idOfKey("not base64 !!").pipe(Effect.flip)

      assert.strictEqual(error.message, "building the extension failed while reading the public key")
    })
  )

  it.effect("writes the content script, manifest and catalogue", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const out = yield* fs.makeTempDirectoryScoped()
      const built = yield* builtInto(out)
      const manifestText = yield* fs.readFileString(path.join(out, "manifest.json"))
      const manifest = yield* Schema.decodeEffect(Manifest)(manifestText)
      const contentScript = yield* fs.readFileString(path.join(out, "content.js"))
      const catalogueWritten = yield* fs.exists(path.join(out, "catalogue.json"))

      assert.strictEqual(manifest.version, built.version)
      assert.include(contentScript, "github.com")
      assert.isTrue(catalogueWritten)
    }).pipe(Effect.scoped, Effect.provide(services))
  )
})
