import { BunServices } from "@effect/platform-bun"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Path, Schema } from "effect"
import { ExtensionId } from "../build/ExtensionBuild.ts"
import * as Bark from "./Bark.ts"

const services = Bark.Bark.layer.pipe(Layer.provideMerge(BunServices.layer))

const builtExtension = Effect.fnUntraced(function* (version: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped()
  const id = yield* Schema.decodeEffect(ExtensionId)("kjimaichfblencjmljojnejjgijicbad")
  yield* fs.writeFileString(path.join(directory, "manifest.json"), `{"version":"${version}"}`)

  return { directory, id, version }
})

describe("Bark", () => {
  it.effect("installs into the profile under the extension's id and version", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const bark = yield* Bark.Bark
      const profile = yield* fs.makeTempDirectoryScoped()
      const built = yield* builtExtension("0.1.0")
      const installed = yield* bark.install({ built, profile })
      const manifestCopied = yield* fs.exists(path.join(installed, "manifest.json"))

      assert.strictEqual(installed, path.join(profile, "Extensions", built.id, "0.1.0"))
      assert.isTrue(manifestCopied)
    }).pipe(Effect.scoped, Effect.provide(services))
  )

  it.effect("replaces an older version instead of keeping both", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const bark = yield* Bark.Bark
      const profile = yield* fs.makeTempDirectoryScoped()
      const older = yield* builtExtension("0.1.0")
      const newer = yield* builtExtension("0.2.0")
      yield* bark.install({ built: older, profile })
      yield* bark.install({ built: newer, profile })
      const versions = yield* fs.readDirectory(path.join(profile, "Extensions", newer.id))

      assert.deepStrictEqual(versions, ["0.2.0"])
    }).pipe(Effect.scoped, Effect.provide(services))
  )

  it("finds Bark's own profile on each platform", () => {
    assert.strictEqual(Bark.defaultProfile("/home/sth", "linux"), "/home/sth/.config/Bark")
    assert.strictEqual(Bark.defaultProfile("/Users/sth", "darwin"), "/Users/sth/Library/Application Support/Bark")
  })
})
