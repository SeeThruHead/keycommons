import { Array, Option, Schema } from "effect"
import * as Action from "./Action.ts"
import * as App from "./App.ts"
import * as Step from "./Step.ts"
import * as UrlPattern from "./UrlPattern.ts"

export const Broken = Schema.Struct({ app: App.AppId, action: Action.Action, since: Schema.String })

export type Broken = typeof Broken.Type

const Fields = Schema.Struct({
  format: Schema.Literal(1),
  apps: Schema.Array(App.App),
  broken: Schema.Array(Broken)
})

type Fields = typeof Fields.Type

const duplicates = <A>(values: ReadonlyArray<A>): ReadonlyArray<A> =>
  Array.dedupe(Array.filter(values, (value, index) => values.indexOf(value) !== index))

const uniqueIds = Schema.makeFilter((fields: Fields) =>
  Array.map(duplicates(Array.map(fields.apps, (app) => app.id)), (id) => ({
    path: ["apps"],
    issue: `two apps have the id ${id}`
  }))
)

const uniquePatterns = Schema.makeFilter((fields: Fields) =>
  Array.map(duplicates(Array.flatMap(fields.apps, (app) => app.match)), (pattern) => ({
    path: ["apps"],
    issue: `two apps match ${pattern}`
  }))
)

const hasAction = (fields: Fields, broken: Broken): boolean =>
  Array.some(fields.apps, (app) => app.id === broken.app && Option.isSome(App.stepFor(broken.action)(app)))

const brokenRefersToMappings = Schema.makeFilter((fields: Fields) =>
  Array.map(
    Array.filter(fields.broken, (broken) => !hasAction(fields, broken)),
    (broken) => ({ path: ["broken"], issue: `${broken.app} has no ${broken.action} mapping` })
  )
)

export const Catalogue = Fields.pipe(
  Schema.check(uniqueIds, uniquePatterns, brokenRefersToMappings),
  Schema.brand("Catalogue")
)

export type Catalogue = typeof Catalogue.Type

export const CatalogueJson = Schema.fromJsonString(Catalogue)

export type Mapping = {
  readonly app: App.App
  readonly groups: UrlPattern.Groups
}

export const mappingFor =
  (url: string) =>
  (catalogue: Catalogue): Option.Option<Mapping> =>
    Array.findFirst(catalogue.apps, (app) => Option.map(App.groupsFor(url)(app), (groups) => ({ app, groups })))

export const isBroken =
  (catalogue: Catalogue) =>
  (app: App.AppId, action: Action.Action): boolean =>
    Array.some(catalogue.broken, (broken) => broken.app === app && broken.action === action)

export type Resolution = Option.Option<{ readonly step: Step.Step; readonly groups: UrlPattern.Groups }>

export const resolve =
  (catalogue: Catalogue, url: string) =>
  (action: Action.Action): Resolution =>
    Option.flatMap(mappingFor(url)(catalogue), (mapping) =>
      isBroken(catalogue)(mapping.app.id, action)
        ? Option.none()
        : Option.map(App.stepFor(action)(mapping.app), (step) => ({ step, groups: mapping.groups }))
    )
