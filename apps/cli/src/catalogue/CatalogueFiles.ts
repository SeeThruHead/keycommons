import { Catalogue } from "@keycommons/catalogue"
import { Array, Context, Effect, FileSystem, Layer, Option, Path, Schema, String as Str } from "effect"

export class CatalogueInvalid extends Schema.TaggedError<CatalogueInvalid, { readonly brand: unique symbol }>()(
  "CatalogueInvalid",
  { problems: Schema.Array(Schema.String) }
) {
  override get message() {
    return `the catalogue has problems:\n${this.problems.map((problem) => `- ${problem}`).join("\n")}`
  }
}

export class CatalogueUnreadable extends Schema.TaggedError<CatalogueUnreadable, { readonly brand: unique symbol }>()(
  "CatalogueUnreadable",
  { path: Schema.String, cause: Schema.Defect() }
) {
  override get message() {
    return `cannot read ${this.path}`
  }
}

const parseYaml = (path: string, text: string) =>
  Effect.try({ try: () => Bun.YAML.parse(text), catch: (cause) => new CatalogueUnreadable({ path, cause }) })

const isYaml = Str.endsWith(".yaml")

const idOfFile = (file: string): string => Str.slice(0, -".yaml".length)(file)

const SameId = Schema.Struct({ id: Schema.String })

const decode = (input: unknown) =>
  Schema.decodeUnknownEffect(Catalogue.Catalogue)(input).pipe(
    Effect.mapError((error) => new CatalogueInvalid({ problems: [error.message] }))
  )

export class CatalogueFiles extends Context.Service<
  CatalogueFiles,
  {
    readonly load: (directory: string) => Effect.Effect<Catalogue.Catalogue, CatalogueInvalid | CatalogueUnreadable>
  }
>()("keycommons/cli/catalogue/CatalogueFiles") {
  static readonly layer = Layer.effect(
    CatalogueFiles,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      const readYaml = Effect.fnUntraced(function* (file: string) {
        const text = yield* fs
          .readFileString(file)
          .pipe(Effect.mapError((cause) => new CatalogueUnreadable({ path: file, cause })))

        return yield* parseYaml(file, text)
      })

      const idProblems = Effect.fnUntraced(function* (file: string, parsed: unknown) {
        const declared = yield* Schema.decodeUnknownEffect(SameId)(parsed).pipe(Effect.option)
        const expected = idOfFile(path.basename(file))

        return Option.match(declared, {
          onNone: () => [],
          onSome: ({ id }) =>
            id === expected ? [] : [`${path.basename(file)} declares id "${id}"; an app's id is its file name`]
        })
      })

      const appFilesIn = Effect.fnUntraced(function* (directory: string) {
        const appsDirectory = path.join(directory, "apps")
        const files = yield* fs
          .readDirectory(appsDirectory)
          .pipe(Effect.mapError((cause) => new CatalogueUnreadable({ path: appsDirectory, cause })))

        return Array.map(Array.sort(Array.filter(files, isYaml), Str.Order), (file) => path.join(appsDirectory, file))
      })

      const brokenIn = Effect.fnUntraced(function* (directory: string) {
        const brokenFile = path.join(directory, "broken.yaml")
        const exists = yield* fs
          .exists(brokenFile)
          .pipe(Effect.mapError((cause) => new CatalogueUnreadable({ path: brokenFile, cause })))

        return exists ? yield* readYaml(brokenFile) : []
      })

      const load = Effect.fn("CatalogueFiles.load")(function* (directory: string) {
        const appFiles = yield* appFilesIn(directory)
        const apps = yield* Effect.forEach(appFiles, readYaml)
        const idMismatches = yield* Effect.forEach(Array.zip(appFiles, apps), ([file, parsed]) =>
          idProblems(file, parsed)
        ).pipe(Effect.map(Array.flatten))
        if (idMismatches.length > 0) return yield* new CatalogueInvalid({ problems: idMismatches })
        const broken = yield* brokenIn(directory)

        return yield* decode({ format: 1, apps, broken: broken ?? [] })
      })

      return CatalogueFiles.of({ load })
    })
  )
}
