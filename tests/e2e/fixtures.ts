import { resolve } from "node:path"
import { type BrowserContext, type Page, test as base } from "@playwright/test"
import { Array, Schema } from "effect"

const extensionDirectory = process.env["KEYCOMMONS_EXTENSION"] ?? resolve(import.meta.dirname, ".extension")

const recordKeysSeenByThePage = `
  window.__keycommons = [];
  window.addEventListener("keydown", (event) => {
    window.__keycommons.push({ key: event.key, trusted: event.isTrusted, claimed: event.defaultPrevented });
  });
`

const SeenKey = Schema.Struct({ key: Schema.String, trusted: Schema.Boolean, claimed: Schema.Boolean })

type SeenKey = typeof SeenKey.Type

const keysSeen = async (page: Page): Promise<ReadonlyArray<SeenKey>> =>
  Schema.decodeUnknownPromise(Schema.Array(SeenKey))(await page.evaluate("window.__keycommons ?? []"))

const isUntouched = (key: SeenKey): boolean => key.trusted && !key.claimed

const isSynthetic = (key: SeenKey): boolean => !key.trusted

export const untouchedKeys = async (page: Page): Promise<ReadonlyArray<string>> =>
  Array.map(Array.filter(await keysSeen(page), isUntouched), (key) => key.key)

export const keysTypedByTheExtension = async (page: Page): Promise<ReadonlyArray<string>> =>
  Array.map(Array.filter(await keysSeen(page), isSynthetic), (key) => key.key)

export const standIn = (body: string): string =>
  `<!doctype html><html><head><title>Stand-in</title></head><body>${body}</body></html>`

export const test = base.extend<{ context: BrowserContext }>({
  context: async ({ playwright }, use) => {
    const context = await playwright.chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [`--disable-extensions-except=${extensionDirectory}`, `--load-extension=${extensionDirectory}`]
    })
    await context.addInitScript({ content: recordKeysSeenByThePage })
    await use(context)
    await context.close()
  }
})

export { expect } from "@playwright/test"
