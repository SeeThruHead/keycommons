import { Target } from "@keycommons/catalogue"
import { computeAccessibleName, getRole } from "dom-accessibility-api"
import { Array, Option, String as Str } from "effect"

const shadowRootsUnder = (root: ParentNode): ReadonlyArray<ShadowRoot> =>
  Array.flatMap(Array.fromIterable(root.querySelectorAll("*")), (element) =>
    element.shadowRoot === null ? [] : [element.shadowRoot, ...shadowRootsUnder(element.shadowRoot)]
  )

const searchRoots = (document: Document): ReadonlyArray<ParentNode> => [document, ...shadowRootsUnder(document)]

const queryAll =
  (document: Document) =>
  (selector: string): ReadonlyArray<Element> =>
    Array.flatMap(searchRoots(document), (root) => Array.fromIterable(root.querySelectorAll(selector)))

const tryQueryAll = (document: Document) => Option.liftThrowable(queryAll(document))

const normalized = (text: string | null): string => Str.toLowerCase(Str.trim(Str.replace(/\s+/g, " ")(text ?? "")))

const reads = (expected: string) => (actual: string | null) => normalized(actual) === normalized(expected)

const roleSelectors: Readonly<Record<string, string>> = {
  link: "a[href], area[href], [role=link]",
  button: "button, input[type=button], input[type=submit], input[type=reset], summary, [role=button]",
  menuitem: "[role=menuitem], [role=menuitemcheckbox], [role=menuitemradio]",
  tab: "[role=tab]",
  textbox:
    "input:not([type]), input[type=text], input[type=email], input[type=url], textarea, [role=textbox], [contenteditable=true]",
  searchbox: "input[type=search], [role=searchbox]",
  combobox: "select, input[list], [role=combobox]"
}

const selectorForRole = (role: string): string => roleSelectors[role] ?? `[role="${CSS.escape(role)}"]`

const fieldSelector =
  "input, textarea, select, [contenteditable=true], [role=textbox], [role=searchbox], [role=combobox]"

const hasRoleAndName = (role: string, name: string) => (element: Element) =>
  getRole(element) === role && reads(name)(computeAccessibleName(element))

const hasLabel = (label: string) => (element: Element) => reads(label)(computeAccessibleName(element))

const innermost = (matches: ReadonlyArray<Element>): ReadonlyArray<Element> =>
  Array.filter(matches, (element) => !Array.some(matches, (other) => other !== element && element.contains(other)))

const candidates = (document: Document) =>
  Target.Target.match({
    role: (target) =>
      Array.filter(queryAll(document)(selectorForRole(target.role)), hasRoleAndName(target.role, target.name)),
    label: (target) => Array.filter(queryAll(document)(fieldSelector), hasLabel(target.label)),
    text: (target) =>
      innermost(Array.filter(queryAll(document)("body *"), (element) => reads(target.text)(element.textContent))),
    testid: (target) => queryAll(document)(`[data-testid="${CSS.escape(target.testid)}"]`),
    css: (target) => Option.getOrElse(tryQueryAll(document)(target.css), () => [])
  })

const isVisible = (element: Element): boolean => element.checkVisibility({ visibilityProperty: true })

const onlyOne = (elements: ReadonlyArray<Element>): Option.Option<Element> =>
  elements.length === 1 ? Array.head(elements) : Option.none()

export const find =
  (document: Document) =>
  (targets: Target.Targets): Option.Option<Element> =>
    Array.findFirst(targets, (target) => onlyOne(Array.filter(candidates(document)(target), isVisible)))
