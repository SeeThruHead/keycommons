import type { Chord } from "@keycommons/catalogue"

export const of = (navigator: Navigator): Chord.Platform =>
  /Mac|iPhone|iPad/.test(navigator.userAgent) ? "mac" : "other"
