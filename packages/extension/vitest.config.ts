import { resolve } from "node:path"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"
import { coverageWarning } from "../../tooling/lint/coverage.ts"

const bar = { lines: 100, branches: 100, functions: 100, statements: 100 }

export default defineConfig({
  test: {
    name: "extension",
    include: ["src/**/*.test.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }]
    },
    reporters: [
      "default",
      coverageWarning(bar, { root: resolve(import.meta.dirname, "../.."), inCi: process.env["CI"] === "true" })
    ],
    coverage: {
      enabled: true,
      provider: "istanbul",
      include: ["src/page/**"],
      exclude: ["**/*.test.ts"],
      reporter: ["text-summary", "json-summary"]
    }
  }
})
