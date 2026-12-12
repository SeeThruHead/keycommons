import { Array, Option, Schema } from "effect"
import * as Action from "./Action.ts"
import * as Expectation from "./Expectation.ts"
import * as Step from "./Step.ts"
import * as UrlPattern from "./UrlPattern.ts"

export const AppId = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: "an app id is lowercase words joined by -" })),
  Schema.brand("AppId")
)

export type AppId = typeof AppId.Type

export const Login = Schema.Literals(["none", "required"])

export const Test = Schema.Struct({
  from: Schema.String.pipe(Schema.check(Schema.isPattern(/^https?:\/\/\S+$/))),
  expect: Expectation.Expectation,
  fixture: Schema.optionalKey(Schema.NonEmptyString)
})

export type Test = typeof Test.Type

const perAction = <S extends Schema.Constraint>(schema: S) =>
  Schema.Struct({
    settings: Schema.optionalKey(schema),
    palette: Schema.optionalKey(schema),
    help: Schema.optionalKey(schema),
    search: Schema.optionalKey(schema),
    home: Schema.optionalKey(schema),
    new: Schema.optionalKey(schema),
    sidebar: Schema.optionalKey(schema)
  })

const Fields = Schema.Struct({
  id: AppId,
  name: Schema.NonEmptyString,
  match: Schema.NonEmptyArray(UrlPattern.UrlPattern),
  revision: Schema.Int.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(1))),
  login: Login,
  actions: perAction(Step.Step),
  tests: perAction(Test)
})

type Fields = typeof Fields.Type

const declared = (record: Readonly<Partial<Record<Action.Action, unknown>>>): ReadonlyArray<Action.Action> =>
  Array.filter(Action.all, (action) => record[action] !== undefined)

const untested = (fields: Fields): ReadonlyArray<Action.Action> =>
  Array.difference(declared(fields.actions), declared(fields.tests))

const unmapped = (fields: Fields): ReadonlyArray<Action.Action> =>
  Array.difference(declared(fields.tests), declared(fields.actions))

const testsMatchActions = Schema.makeFilter((fields: Fields) => [
  ...Array.map(untested(fields), (action) => ({ path: ["tests", action], issue: `${action} has no test` })),
  ...Array.map(unmapped(fields), (action) => ({
    path: ["actions", action],
    issue: `${action} has a test but no action`
  }))
])

const startsOutsideTheApp = (fields: Fields, test: Test): boolean =>
  !Array.some(fields.match, UrlPattern.test(test.from))

const testEntries = (fields: Fields): ReadonlyArray<readonly [Action.Action, Test]> =>
  Array.flatMap(Action.all, (action) =>
    Array.map(Array.fromOption(Option.fromUndefinedOr(fields.tests[action])), (test) => [action, test] as const)
  )

const testsStartOnTheApp = Schema.makeFilter((fields: Fields) =>
  Array.map(
    Array.filter(testEntries(fields), ([, test]) => startsOutsideTheApp(fields, test)),
    ([action, test]) => ({
      path: ["tests", action, "from"],
      issue: `${test.from} is not matched by this app's match patterns`
    })
  )
)

export const App = Fields.pipe(Schema.check(testsMatchActions, testsStartOnTheApp), Schema.brand("App"))

export type App = typeof App.Type

export const stepFor =
  (action: Action.Action) =>
  (app: App): Option.Option<Step.Step> =>
    Option.fromUndefinedOr(app.actions[action])

export const actionsOf = (app: App): ReadonlyArray<Action.Action> => declared(app.actions)

export const testOf =
  (action: Action.Action) =>
  (app: App): Option.Option<Test> =>
    Option.fromUndefinedOr(app.tests[action])

export const groupsFor =
  (url: string) =>
  (app: App): Option.Option<UrlPattern.Groups> =>
    Array.findFirst(app.match, UrlPattern.exec(url))
