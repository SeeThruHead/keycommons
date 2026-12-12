import * as Path from "node:path"
import { Predicate } from "effect"

type Loc = { readonly start: { readonly line: number }; readonly end: { readonly line: number } }

type Node = { readonly type: string; readonly loc: Loc; readonly parent?: Node | null }

type Report = { readonly node: Node; readonly message: string }

type Context = {
  readonly filename: string
  readonly report: (report: Report) => void
  readonly sourceCode: { readonly getAllComments: () => ReadonlyArray<Node> }
}

type Visitor = Readonly<Record<string, (node: Node) => void>>

type Rule = { readonly meta: { readonly type: "problem" }; readonly create: (context: Context) => Visitor }

type Member = {
  readonly root: string
  readonly kind: "apps" | "packages" | "suite"
  readonly name: string
  readonly dir: string
}

const isNode = (value: unknown): value is Node => Predicate.hasProperty(value, "type") && Predicate.isString(value.type)

const field = (node: unknown, key: string): unknown => (Predicate.hasProperty(node, key) ? node[key] : undefined)

const nameOf = (node: unknown): string | undefined => {
  const name = field(node, "name")

  return Predicate.isString(name) ? name : undefined
}

const memberParts = (
  node: unknown
): { readonly object: string | undefined; readonly property: string | undefined } => ({
  object: nameOf(field(node, "object")),
  property: nameOf(field(node, "property"))
})

const isFunction = (node: Node): boolean =>
  ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"].includes(node.type)

const rule = (create: (context: Context) => Visitor): Rule => ({ meta: { type: "problem" }, create })

const reportAll =
  (context: Context, message: string) =>
  (node: Node): void =>
    context.report({ node, message })

const posix = (file: string): string => file.split(Path.sep).join("/")

const workspaceMember = /^(.*)\/(apps|packages)\/([^/]+)\//

const suiteMember = /^(.*)\/suite\//

const kindOf = (kind: string | undefined): "apps" | "packages" => (kind === "apps" ? "apps" : "packages")

const workspaceOf = (path: string): Member | undefined => {
  const found = workspaceMember.exec(path)
  if (found === null) return undefined
  const root = found[1] ?? ""
  const kind = kindOf(found[2])
  const name = found[3] ?? ""

  return { root, kind, name, dir: `${root}/${kind}/${name}/` }
}

const suiteOf = (path: string): Member | undefined => {
  const found = suiteMember.exec(path)
  if (found === null) return undefined
  const root = found[1] ?? ""

  return { root, kind: "suite", name: "suite", dir: `${root}/suite/` }
}

const deeper = (a: Member | undefined, b: Member | undefined): Member | undefined => {
  if (a === undefined) return b
  if (b === undefined) return a

  return b.root.length > a.root.length ? b : a
}

const memberOf = (file: string): Member | undefined => {
  const path = posix(Path.resolve(file))

  return deeper(workspaceOf(path), suiteOf(path))
}

const srcPath = (file: string): string | undefined => {
  const normalized = posix(Path.resolve(file))
  const member = memberOf(file)
  const inPackageSource = member?.kind === "packages" && normalized.startsWith(`${member.dir}src/`)
  if (inPackageSource) return `${member.name}/${normalized.slice(`${member.dir}src/`.length)}`
  const index = normalized.lastIndexOf("/src/")

  return index === -1 ? undefined : normalized.slice(index + "/src/".length)
}

const isEntryPoint = (file: string): boolean => {
  if (srcPath(file) === "app/server.ts") return true

  return /\/tools\/[^/]+\.ts$/.test(posix(file))
}

const mutatingMethods = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"])

const isModuleName = (name: string | undefined): boolean => name !== undefined && /^[A-Z]/.test(name)

const freshValueTypes = new Set([
  "ObjectExpression",
  "ArrayExpression",
  "ArrowFunctionExpression",
  "FunctionExpression"
])

const isFreshValue = (node: unknown): boolean => isNode(node) && freshValueTypes.has(node.type)

const freshReceiverTypes = new Set(["CallExpression", "NewExpression", "ArrayExpression", "AwaitExpression"])

const hasFreshReceiver = (callee: unknown): boolean => {
  const receiver = field(callee, "object")

  return isNode(receiver) && freshReceiverTypes.has(receiver.type)
}

const nestedInIf = (node: Node): boolean => {
  const parent: unknown = node.parent
  if (!isNode(parent)) return false
  if (isFunction(parent)) return false
  if (parent.type === "IfStatement" && field(parent, "alternate") === node) return nestedInIf(parent)
  if (parent.type === "IfStatement") return true

  return nestedInIf(parent)
}

const isEffectGenCall = (node: unknown): boolean => {
  if (!isNode(node) || node.type !== "CallExpression") return false

  const callee = memberParts(field(node, "callee"))

  return callee.object === "Effect" && callee.property === "gen"
}

const returnsOnlyEffectGen = (body: unknown): boolean => {
  if (isEffectGenCall(body)) return true
  if (!isNode(body) || body.type !== "BlockStatement") return false

  const statements = field(body, "body")
  if (!Array.isArray(statements) || statements.length !== 1) return false

  return isEffectGenCall(field(statements[0], "argument"))
}

const isThunkArgument = (node: Node): boolean => {
  const params = field(node, "params")
  if (!Array.isArray(params) || params.length > 0) return false

  return node.parent?.type === "CallExpression"
}

const isAsConst = (node: Node): boolean => nameOf(field(field(node, "typeAnnotation"), "typeName")) === "const"

const runtimes = new Set(["Effect", "BunRuntime", "NodeRuntime"])

const rules: Readonly<Record<string, Rule>> = {
  "no-loops": rule((context) => {
    const report = reportAll(context, "no loops; use Array methods, Effect.forEach or recursion")

    return {
      ForStatement: report,
      ForInStatement: report,
      ForOfStatement: report,
      WhileStatement: report,
      DoWhileStatement: report
    }
  }),

  "no-let": rule((context) => ({
    VariableDeclaration: (node) => {
      const kind = field(node, "kind")
      if (kind !== "let" && kind !== "var") return

      context.report({ node, message: "const only; no let or var" })
    }
  })),

  "no-mutation": rule((context) => ({
    CallExpression: (node) => {
      const parts = memberParts(field(node, "callee"))
      const args = field(node, "arguments")
      const first = Array.isArray(args) ? args[0] : undefined

      if (parts.object === "Object" && parts.property === "assign" && !isFreshValue(first))
        return context.report({
          node,
          message: "Object.assign onto an existing value mutates it; spread into a new object"
        })
      if (parts.property === undefined || !mutatingMethods.has(parts.property)) return
      if (isModuleName(parts.object)) return
      if (hasFreshReceiver(field(node, "callee"))) return

      context.report({
        node,
        message: `${parts.property}() mutates in place; use a non-mutating alternative (toSorted, toReversed, spread)`
      })
    },
    AssignmentExpression: (node) => {
      if (field(field(node, "left"), "type") !== "MemberExpression") return

      context.report({ node, message: "no property assignment; build a new value" })
    },
    UpdateExpression: reportAll(context, "no ++ or --; build a new value")
  })),

  "no-comments": rule((context) => ({
    Program: () =>
      context.sourceCode.getAllComments().forEach(reportAll(context, "no comments; rationale goes in the commit"))
  })),

  "no-nested-if": rule((context) => ({
    IfStatement: (node) => {
      if (!nestedInIf(node)) return

      context.report({ node, message: "no nested if; use guard clauses or a named helper" })
    }
  })),

  "no-multiline-logical": rule((context) => ({
    LogicalExpression: (node) => {
      if (node.parent?.type === "LogicalExpression") return
      if (field(node, "operator") === "??") return
      if (node.loc.start.line === node.loc.end.line) return

      context.report({
        node,
        message: "no multi-line && / || chains; move the condition into a named helper of guard clauses"
      })
    }
  })),

  "no-casts": rule((context) => ({
    TSAsExpression: (node) => {
      if (isAsConst(node)) return

      context.report({ node, message: "no casts; restructure until it typechecks" })
    },
    TSTypeAssertion: reportAll(context, "no casts; restructure until it typechecks")
  })),

  "run-at-entry-only": rule((context) => ({
    MemberExpression: (node) => {
      const parts = memberParts(node)
      if (parts.object === undefined || !runtimes.has(parts.object)) return
      if (parts.property === undefined || !parts.property.startsWith("run")) return
      if (isEntryPoint(context.filename)) return

      context.report({ node, message: "Effect.run* and runMain belong only in src/app/server.ts and tools/ scripts" })
    }
  })),

  "no-gen-wrapper": rule((context) => {
    const check = (node: Node) => {
      if (isThunkArgument(node)) return
      if (!returnsOnlyEffectGen(field(node, "body"))) return

      context.report({
        node,
        message: "a function that only returns Effect.gen should be Effect.fn or Effect.fnUntraced"
      })
    }

    return { FunctionDeclaration: check, FunctionExpression: check, ArrowFunctionExpression: check }
  })
}

export default { meta: { name: "house" }, rules }
