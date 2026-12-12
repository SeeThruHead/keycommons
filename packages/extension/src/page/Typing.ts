import { Array, Option } from "effect"

const textInputTypes = new Set(["text", "search", "email", "url", "tel", "password", "number", "date", "time"])

const textRoles = new Set(["textbox", "searchbox", "combobox"])

const isTextInput = (element: Element): boolean =>
  element instanceof HTMLInputElement && textInputTypes.has(element.type)

const isTextField = (element: Element): boolean => {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true
  if (element instanceof HTMLElement && element.isContentEditable) return true
  if (textRoles.has(element.getAttribute("role") ?? "")) return true
  return isTextInput(element)
}

const isElement = (target: EventTarget): target is Element => target instanceof Element

export const isTyping = (event: Event): boolean =>
  Array.head(event.composedPath()).pipe(Option.filter(isElement), Option.exists(isTextField))
