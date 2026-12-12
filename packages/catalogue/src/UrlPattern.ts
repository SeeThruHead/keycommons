import { Array, Option, Record, Schema, String as Str } from "effect"

const compile = Option.liftThrowable((pattern: string) => new URLPattern(pattern))

export const UrlPattern = Schema.String.pipe(
  Schema.check(
    Schema.makeFilter((pattern: string) =>
      Option.isSome(compile(pattern)) ? undefined : `"${pattern}" is not a URL pattern like https://github.com/*`
    )
  ),
  Schema.brand("UrlPattern")
)

export type UrlPattern = typeof UrlPattern.Type

export type Groups = Readonly<Record<string, string>>

const isNamed = (name: string): boolean => !/^\d+$/.test(name)

const namedOnly = (groups: Readonly<Record<string, string | undefined>>): Groups =>
  Record.fromEntries(
    Array.flatMap(Record.toEntries(groups), ([name, value]) =>
      isNamed(name) && value !== undefined ? [[name, value] as const] : []
    )
  )

export const exec =
  (url: string) =>
  (pattern: UrlPattern): Option.Option<Groups> =>
    compile(pattern).pipe(
      Option.flatMap((compiled) => Option.fromNullishOr(compiled.exec(url))),
      Option.map((result) => ({ ...namedOnly(result.hostname.groups), ...namedOnly(result.pathname.groups) }))
    )

export const test =
  (url: string) =>
  (pattern: UrlPattern): boolean =>
    Option.isSome(exec(url)(pattern))

const fillSegment =
  (groups: Groups) =>
  (segment: string): string =>
    Str.startsWith(":")(segment) ? (groups[Str.slice(1)(segment)] ?? segment) : segment

export const fill = (template: string, groups: Groups): string =>
  Array.map(Str.split(template, "/"), fillSegment(groups)).join("/")
