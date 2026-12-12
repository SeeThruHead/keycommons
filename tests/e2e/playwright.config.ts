import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  workers: 4,
  forbidOnly: process.env["CI"] === "true",
  reporter: process.env["CI"] === "true" ? [["list"], ["html", { open: "never" }]] : "list",
  use: { trace: "retain-on-failure" }
})
