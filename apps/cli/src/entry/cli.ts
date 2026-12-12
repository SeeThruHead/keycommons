import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Config, Console, Effect, Layer, Option } from "effect"
import { Command, Flag } from "effect/cli"
import * as Bark from "../bark/Bark.ts"
import { CatalogueFiles } from "../catalogue/CatalogueFiles.ts"
import { ExtensionBuild } from "../build/ExtensionBuild.ts"

const repoRoot = new URL("../../../../", import.meta.url).pathname

const catalogueDirectory = Flag.String("catalogue").pipe(
  Flag.withDescription("The catalogue folder, holding apps/<app>.yaml"),
  Flag.withDefault(`${repoRoot}catalogue`)
)

const out = Flag.String("out").pipe(
  Flag.withDescription("Where the unpacked extension is written"),
  Flag.withDefault(`${repoRoot}packages/extension/dist`)
)

const check = Command.make(
  "check",
  { catalogue: catalogueDirectory },
  Effect.fn(function* ({ catalogue }) {
    const files = yield* CatalogueFiles
    const loaded = yield* files.load(catalogue)

    yield* Console.log(`The catalogue is valid: ${loaded.apps.length} apps.`)
  })
).pipe(Command.withDescription("Decode every app mapping and report problems"))

const build = Command.make(
  "build",
  { catalogue: catalogueDirectory, out },
  Effect.fn(function* (input) {
    const files = yield* CatalogueFiles
    const extension = yield* ExtensionBuild
    const catalogue = yield* files.load(input.catalogue)
    const built = yield* extension.build({ catalogue, out: input.out })

    yield* Console.log(`Built Keycommons ${built.version} (${built.id}) into ${built.directory}`)
  })
).pipe(Command.withDescription("Build the unpacked extension with the catalogue inside"))

const installBark = Command.make(
  "install-bark",
  {
    catalogue: catalogueDirectory,
    out,
    profile: Flag.String("profile").pipe(
      Flag.withDescription("Bark's profile folder (BARK_PROFILE_DIR); defaults to Bark's own"),
      Flag.optional
    )
  },
  Effect.fn(function* (input) {
    const files = yield* CatalogueFiles
    const extension = yield* ExtensionBuild
    const bark = yield* Bark.Bark
    const home = yield* Config.String("HOME")
    const profile = Option.getOrElse(input.profile, () => Bark.defaultProfile(home, process.platform))
    const catalogue = yield* files.load(input.catalogue)
    const built = yield* extension.build({ catalogue, out: input.out })
    const installed = yield* bark.install({ built, profile })

    yield* Console.log(`Installed into ${installed}. Restart Bark to load it.`)
  })
).pipe(Command.withDescription("Build the extension and copy it into a Bark profile"))

const services = Layer.mergeAll(CatalogueFiles.layer, ExtensionBuild.layer, Bark.Bark.layer).pipe(
  Layer.provideMerge(BunServices.layer)
)

Command.make("keycommons").pipe(
  Command.withDescription("Tools for the Keycommons catalogue and extension"),
  Command.withSubcommands([check, build, installBark]),
  Command.run({ version: "0.1.0" }),
  Effect.provide(services),
  BunRuntime.runMain
)
