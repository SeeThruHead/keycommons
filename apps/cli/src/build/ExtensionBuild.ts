import { Catalogue } from "@keycommons/catalogue"
import { Array, Context, Effect, FileSystem, Layer, Path, Schema, String as Str } from "effect"
import * as Base64 from "effect/encoding/Base64"

export class BuildFailed extends Schema.TaggedError<BuildFailed, { readonly brand: unique symbol }>()("BuildFailed", {
  step: Schema.String,
  cause: Schema.Defect()
}) {
  override get message() {
    return `building the extension failed while ${this.step}`
  }
}

const failedWhile = (step: string) => (cause: unknown) => new BuildFailed({ step, cause })

export const ExtensionId = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^[a-p]{32}$/)),
  Schema.brand("ExtensionId")
)

export type ExtensionId = typeof ExtensionId.Type

export type Built = {
  readonly directory: string
  readonly id: ExtensionId
  readonly version: string
}

const extensionAlphabet = "abcdefghijklmnop"

const hexToExtensionAlphabet = (hex: string): string =>
  Array.map(Str.split(hex, ""), (digit) => extensionAlphabet[Number.parseInt(digit, 16)] ?? "").join("")

const sha256Hex = (bytes: Uint8Array): string => new Bun.CryptoHasher("sha256").update(bytes).digest("hex")

export const idOfKey = (publicKey: string): Effect.Effect<ExtensionId, BuildFailed> =>
  Effect.fromResult(Base64.decode(Str.trim(publicKey))).pipe(
    Effect.mapBoth({
      onFailure: failedWhile("reading the public key"),
      onSuccess: (der) => hexToExtensionAlphabet(Str.slice(0, 32)(sha256Hex(der)))
    }),
    Effect.flatMap((id) => Schema.decodeEffect(ExtensionId)(id).pipe(Effect.orDie))
  )

const PackageJson = Schema.fromJsonString(Schema.Struct({ version: Schema.String }))

const Json = Schema.fromJsonString(Schema.Unknown)

const JsonString = Schema.fromJsonString(Schema.String)

export const manifest = (version: string, publicKey: string) => ({
  manifest_version: 3,
  name: "Keycommons",
  version,
  description: "Standard keyboard shortcuts for every web app: ⌘, (Ctrl+,) opens the app's own settings.",
  key: Str.trim(publicKey),
  permissions: ["storage"],
  content_scripts: [{ matches: ["<all_urls>"], js: ["content.js"], run_at: "document_start" }]
})

type BuildInput = {
  readonly catalogue: Catalogue.Catalogue
  readonly out: string
}

export class ExtensionBuild extends Context.Service<
  ExtensionBuild,
  {
    readonly build: (input: BuildInput) => Effect.Effect<Built, BuildFailed>
  }
>()("keycommons/cli/build/ExtensionBuild") {
  static readonly layer = Layer.effect(
    ExtensionBuild,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const extensionRoot = path.dirname(Bun.resolveSync("@keycommons/extension/package.json", import.meta.dirname))

      const readSource = (file: string) =>
        fs.readFileString(path.join(extensionRoot, file)).pipe(Effect.mapError(failedWhile(`reading ${file}`)))

      const writeOutput = (out: string, file: string, text: string) =>
        fs.writeFileString(path.join(out, file), text).pipe(Effect.mapError(failedWhile(`writing ${file}`)))

      const versionOfExtension = Effect.gen(function* () {
        const packageText = yield* readSource("package.json")
        const { version } = yield* Schema.decodeEffect(PackageJson)(packageText).pipe(Effect.orDie)

        return version
      })

      const bundle = Effect.fnUntraced(function* (out: string, catalogueJson: string) {
        const catalogueLiteral = yield* Schema.encodeEffect(JsonString)(catalogueJson).pipe(Effect.orDie)
        const result = yield* Effect.tryPromise({
          try: () =>
            Bun.build({
              entrypoints: [path.join(extensionRoot, "src/entry/content.ts")],
              outdir: out,
              target: "browser",
              format: "iife",
              minify: true,
              define: { KEYCOMMONS_CATALOGUE: catalogueLiteral }
            }),
          catch: failedWhile("bundling the content script")
        })
        if (!result.success) return yield* new BuildFailed({ step: "bundling the content script", cause: result.logs })
      })

      const build = Effect.fn("ExtensionBuild.build")(function* (input: BuildInput) {
        const catalogueJson = yield* Schema.encodeEffect(Catalogue.CatalogueJson)(input.catalogue).pipe(Effect.orDie)
        const publicKey = yield* readSource("static/public-key.txt")
        const version = yield* versionOfExtension
        const id = yield* idOfKey(publicKey)
        const manifestJson = yield* Schema.encodeEffect(Json)(manifest(version, publicKey)).pipe(Effect.orDie)

        yield* fs
          .remove(input.out, { recursive: true, force: true })
          .pipe(Effect.mapError(failedWhile("clearing the output")))
        yield* bundle(input.out, catalogueJson)
        yield* writeOutput(input.out, "manifest.json", manifestJson)
        yield* writeOutput(input.out, "catalogue.json", catalogueJson)

        return { directory: input.out, id, version }
      })

      return ExtensionBuild.of({ build })
    })
  )
}
