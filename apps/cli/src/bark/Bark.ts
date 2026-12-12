import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect"
import type { Built } from "../build/ExtensionBuild.ts"

export class InstallFailed extends Schema.TaggedError<InstallFailed, { readonly brand: unique symbol }>()(
  "InstallFailed",
  { profile: Schema.String, cause: Schema.Defect() }
) {
  override get message() {
    return `could not copy the extension into the Bark profile at ${this.profile}`
  }
}

export const defaultProfile = (home: string, platform: NodeJS.Platform): string =>
  platform === "darwin" ? `${home}/Library/Application Support/Bark` : `${home}/.config/Bark`

export class Bark extends Context.Service<
  Bark,
  {
    readonly install: (input: {
      readonly built: Built
      readonly profile: string
    }) => Effect.Effect<string, InstallFailed>
  }
>()("keycommons/cli/bark/Bark") {
  static readonly layer = Layer.effect(
    Bark,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      const install = Effect.fn("Bark.install")(
        function* (input: { readonly built: Built; readonly profile: string }) {
          const extensionDirectory = path.join(input.profile, "Extensions", input.built.id)
          const versionDirectory = path.join(extensionDirectory, input.built.version)
          yield* fs.remove(extensionDirectory, { recursive: true, force: true })
          yield* fs.makeDirectory(versionDirectory, { recursive: true })
          yield* fs.copy(input.built.directory, versionDirectory)

          return versionDirectory
        },
        (effect, input) => Effect.mapError(effect, (cause) => new InstallFailed({ profile: input.profile, cause }))
      )

      return Bark.of({ install })
    })
  )
}
