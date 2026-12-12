# Keycommons

Standard keyboard shortcuts for every web app, the way an operating system has them: ⌘, (Ctrl+, on Linux and Windows) opens the app's settings, ⌘K its command palette, and so on. A browser extension catches the keys and runs a per-app mapping from a shared catalogue in this repo.

## Layout

- `catalogue/apps/<app>.yaml`: one mapping per web app. Data only, decoded by the Schema in `packages/catalogue`.
- `packages/catalogue`: the mapping format (Effect Schema), the standard shortcut table, and the pure lookups (which app a URL belongs to, which step an action runs).
- `tooling/lint`: the oxlint house rules and their fixture test. `tooling/hooks`: the commit-msg attribution check.

## Commands

Each package has `typecheck`, `lint`, `format`, `format:check` and `test` scripts. `bun run check` runs them all through moon (`moon run :check`), cached by inputs.

## Rules for mappings

- Prefer `navigate` (a URL) over `click`, and target elements by role and accessible name before label, text, test id, and CSS last.
- Every action has a test: where it starts and what the user sees afterwards. A mapping without a test does not decode.
- A site with no mapping is left alone: the key goes to the page and the browser as if the extension were not installed.

## What reviewers check instead

Single level of abstraction, names that say what a value means, brands on values with domain meaning, and that every test would fail if the behaviour it guards broke.
