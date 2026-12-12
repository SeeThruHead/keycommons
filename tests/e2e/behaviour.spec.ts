import type { BrowserContext } from "@playwright/test"
import { expect, standIn, test, untouchedKeys } from "./fixtures.ts"

const serveEverywhere = (context: BrowserContext, body: string) =>
  context.route("**/*", (route) => route.fulfill({ status: 200, contentType: "text/html", body: standIn(body) }))

test("a site with no mapping gets every key untouched", async ({ context, page }) => {
  await serveEverywhere(context, "<main>Example</main>")

  await page.goto("https://example.com/")
  await page.keyboard.press("ControlOrMeta+Comma")

  await expect.poll(() => untouchedKeys(page)).toContain(",")
  expect(page.url()).toBe("https://example.com/")
})

test("a plain / typed into a text field stays in the field", async ({ context, page }) => {
  await serveEverywhere(context, `<input aria-label="Comment">`)

  await page.goto("https://github.com/")
  await page.getByLabel("Comment").click()
  await page.keyboard.press("Slash")

  await expect(page.getByLabel("Comment")).toHaveValue("/")
})

test("settings still opens from inside a text field", async ({ context, page }) => {
  await serveEverywhere(context, `<input aria-label="Comment">`)

  await page.goto("https://github.com/")
  await page.getByLabel("Comment").click()
  await page.keyboard.press("ControlOrMeta+Comma")

  await page.waitForURL("https://github.com/settings/profile")
})
