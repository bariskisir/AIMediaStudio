# Repository Guidelines

## Project Structure & Module Organization

AI Media Studio is an Electron desktop application built with TypeScript, Vite, React, and CSS modules.

- `src/main/` contains Electron bootstrap, IPC, credentials, settings, sessions, logging, telemetry, tray, updates, window management, and media services.
- `src/preload/` exposes the typed bridge between Electron and the renderer.
- `src/renderer/src/` contains the React app: `features/` (workspace and settings), `layout/`, `ui/`, `hooks/`, `state/`, `i18n/`, `styles/`, and `utils/`.
- `src/shared/` holds cross-process types, defaults, constants, and IPC contracts in `src/shared/types.ts` and `src/shared/ipc.ts`.
- `tests/` contains Vitest unit tests named after the unit under test (for example, `GenerationService.test.ts`).
- `build/` contains application and tray icons; `scripts/generate-icons.mjs` generates icon variants.

Use the configured aliases `@main`, `@shared`, and `@renderer` instead of long relative imports.

## Build, Test, and Development Commands

- `npm run dev` starts Vite and Electron for local development.
- `npm run typecheck` checks both main/preload and renderer TypeScript projects.
- `npm run lint` runs Biome on application, test, and Vite configuration code.
- `npm run format:check` verifies Prettier formatting; `npm run format` applies it.
- `npm test` runs the Vitest suite once; `npm run test:watch` keeps it running.
- `npm run build` type-checks and produces `out/` build output. Use `npm run package:win` or `npm run package:linux` for installers.

Node.js 24 or later is required. Run `npm install` after pulling dependency changes.

## Coding Style & Naming Conventions

Write TypeScript with two-space indentation, LF endings, single quotes, no semicolons, and trailing commas, as enforced by Prettier. Use PascalCase for React components, services, and types (for example, `MediaWorkspace.tsx`, `SettingsStore.ts`); use camelCase for functions, hooks, and variables. Keep component-local styles in matching `*.module.css` files. Add new renderer state to the `AppStore` reducers in `src/renderer/src/state/` and new translations to every dictionary under `src/renderer/src/i18n/locales/`. Do not add code comments.

## Testing Guidelines

Add or update focused Vitest tests in `tests/` for behavior changes, especially IPC, settings, sessions, provider, and security logic. Test files use `*.test.ts` and run in Node with the same import aliases as the app. There is no stated coverage threshold; maintain meaningful coverage of changed branches and error paths. Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run format:check` before committing.

## Commit & Pull Request Guidelines

Use concise, imperative Conventional Commit-style subjects such as `feat: add tray settings` or `fix(providers): trust OS certificates`. Keep commits scoped. PRs should describe the user-visible change and testing performed, link relevant issues, and include screenshots for renderer/UI changes. Do not commit API keys, tokens, logs containing secrets, or generated `out/` and release artifacts.
