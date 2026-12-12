import { Effect, Option, Schema } from "effect"

export const Settings = Schema.Struct({
  characterKeys: Schema.Boolean
})

export type Settings = typeof Settings.Type

export const defaults: Settings = { characterKeys: true }

export class SettingsUnreadable extends Schema.TaggedError<SettingsUnreadable, { readonly brand: unique symbol }>()(
  "SettingsUnreadable",
  { cause: Schema.Defect() }
) {
  override get message() {
    return "the saved Keycommons settings could not be read, so the defaults apply"
  }
}

const Stored = Schema.Struct({ settings: Schema.optionalKey(Settings) })

export const load = Effect.tryPromise({
  try: () => chrome.storage.sync.get("settings"),
  catch: (cause) => new SettingsUnreadable({ cause })
}).pipe(
  Effect.flatMap(Schema.decodeUnknownEffect(Stored)),
  Effect.map(({ settings }) => Option.getOrElse(Option.fromUndefinedOr(settings), () => defaults)),
  Effect.tapError(Effect.logWarning),
  Effect.orElseSucceed(() => defaults),
  Effect.withSpan("Settings.load")
)
