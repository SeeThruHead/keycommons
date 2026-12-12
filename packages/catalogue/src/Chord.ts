import { Array, Option, Schema, String as Str } from "effect"

export const Platform = Schema.Literals(["mac", "other"])

export type Platform = typeof Platform.Type

export type Pressed = {
  readonly key: string
  readonly code: string
  readonly ctrlKey: boolean
  readonly metaKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
}

export type Chord = {
  readonly mod: boolean
  readonly shift: boolean
  readonly alt: boolean
  readonly key: string
  readonly code: string
}

const modifierWord = Schema.Literals(["Mod", "Ctrl", "Meta", "Alt", "Shift"])

type ModifierWord = typeof modifierWord.Type

const namedKey =
  "Escape|Enter|Tab|Space|Backspace|Delete|Home|End|PageUp|PageDown|ArrowUp|ArrowDown|ArrowLeft|ArrowRight"

const keyToken = new RegExp(`^((Mod|Ctrl|Meta|Alt|Shift)\\+)*(${namedKey}|F[1-9][0-2]?|[^\\s+]|\\+)$`)

const isKeyToken = (token: string): boolean => keyToken.test(token)

export const KeySequence = Schema.String.pipe(
  Schema.check(
    Schema.makeFilter((text: string) =>
      Str.split(Str.trim(text), " ").every(isKeyToken)
        ? undefined
        : `"${text}" is not a key sequence like "?", "g s" or "Mod+K"`
    )
  ),
  Schema.brand("KeySequence")
)

export type KeySequence = typeof KeySequence.Type

export type Typed = {
  readonly key: string
  readonly ctrl: boolean
  readonly meta: boolean
  readonly alt: boolean
  readonly shift: boolean
}

const keyOf = (token: string): string =>
  Str.endsWith("++")(token) ? "+" : Option.getOrElse(Array.last(Str.split(token, "+")), () => token)

const asTyped = (key: string, shift: boolean): string => {
  if (!/^[a-z]$/i.test(key)) return key
  return shift ? Str.toUpperCase(key) : Str.toLowerCase(key)
}

const wordsOf = (token: string): ReadonlyArray<ModifierWord> =>
  Array.filter(Array.dropRight(Str.split(token, "+"), 1), Schema.is(modifierWord))

const holds = (words: ReadonlyArray<ModifierWord>, word: ModifierWord): boolean => words.includes(word)

const typedOf =
  (platform: Platform) =>
  (token: string): Typed => {
    const words = wordsOf(token)
    const mod = holds(words, "Mod")
    const shift = holds(words, "Shift")

    return {
      key: asTyped(keyOf(token), shift),
      ctrl: holds(words, "Ctrl") || (mod && platform === "other"),
      meta: holds(words, "Meta") || (mod && platform === "mac"),
      alt: holds(words, "Alt"),
      shift
    }
  }

export const typed =
  (platform: Platform) =>
  (sequence: KeySequence): ReadonlyArray<Typed> =>
    Array.map(Str.split(Str.trim(sequence), " "), typedOf(platform))

const modHeld = (platform: Platform, pressed: Pressed): boolean =>
  platform === "mac" ? pressed.metaKey : pressed.ctrlKey

const otherHeld = (platform: Platform, pressed: Pressed): boolean =>
  platform === "mac" ? pressed.ctrlKey : pressed.metaKey

const isCharacter = (chord: Chord): boolean => !chord.mod && !chord.alt

const sameKey = (chord: Chord, pressed: Pressed): boolean =>
  Str.toLowerCase(pressed.key) === chord.key || pressed.code === chord.code

const sameModifiers = (platform: Platform, chord: Chord, pressed: Pressed): boolean => {
  if (otherHeld(platform, pressed)) return false
  if (modHeld(platform, pressed) !== chord.mod) return false
  if (pressed.altKey !== chord.alt) return false
  return isCharacter(chord) || pressed.shiftKey === chord.shift
}

const sameCharacter = (chord: Chord, pressed: Pressed): boolean => pressed.key === chord.key

export const matches =
  (platform: Platform, pressed: Pressed) =>
  (chord: Chord): boolean => {
    if (!sameModifiers(platform, chord, pressed)) return false
    return isCharacter(chord) ? sameCharacter(chord, pressed) : sameKey(chord, pressed)
  }

export const isCharacterChord = isCharacter

const glyphs: Readonly<
  Record<Platform, { readonly mod: string; readonly alt: string; readonly shift: string; readonly join: string }>
> = {
  mac: { mod: "⌘", alt: "⌥", shift: "⇧", join: "" },
  other: { mod: "Ctrl", alt: "Alt", shift: "Shift", join: "+" }
}

export const label =
  (platform: Platform) =>
  (chord: Chord): string => {
    const glyph = glyphs[platform]
    const parts = [
      chord.mod ? [glyph.mod] : [],
      chord.alt ? [glyph.alt] : [],
      chord.shift ? [glyph.shift] : [],
      [Str.toUpperCase(chord.key)]
    ]

    return Array.flatten(parts).join(glyph.join)
  }
