# AGENTS.md

Rules for AI coding agents and human contributors. Read this file before changing anything.
`docs/architecture.md` (decisions, data flow) and `docs/features.md` (scope, status) hold the details. If they conflict with this file, this file wins and the conflict gets fixed.

## Project

A handwriting and drawing canvas for the browser: low-latency inking with pen, touch, mouse and graphics tablets on one square canvas. Web first (desktop browsers and iPad Safari). Native (Expo) and desktop (Tauri) hosts come later and reuse the same core.

Principles, in priority order:

1. **Feel first.** Input latency and stroke precision beat feature count.
2. **Simple over clever.** Use established patterns. No speculative abstractions. Measure before optimizing.
3. **Calm, minimal UI.** Few controls. Settings live in panels, not in the main toolbar.
4. **Accessible and predictable.** Use platform-typical interaction, keyboard support and visible focus.
5. **Private.** No network calls, no tracking, no analytics. All data stays on the device.

## Commands

Run everything from the repository root. Package manager: **pnpm only** (version pinned in `package.json`). Node version: `.node-version`.

| Task                  | Command                                                         |
| --------------------- | --------------------------------------------------------------- |
| Install               | `pnpm install`                                                  |
| Web dev server        | `pnpm dev` (on a tablet in the same network: `pnpm dev --host`) |
| Production build      | `pnpm build`                                                    |
| Lint and format check | `pnpm check` (fix: `pnpm check:fix`)                            |
| Typecheck             | `pnpm typecheck`                                                |
| Tests                 | `pnpm test`                                                     |
| All quality gates     | `pnpm verify`                                                   |

Tooling is added when it is first needed, together with its script, and this table is updated in the same change. `pnpm verify` always runs every gate that exists: check, typecheck, test and build.

## Repository layout

```text
apps/
  web/              Vite + React + Tailwind. The only place that wires everything together.
    src/canvas/     Canvas 2D renderer: static layer (paper and committed ink) and live layer (active stroke, overlays).
    src/hooks/      Headless React hooks over the core store. No DOM APIs, so they can later move into a shared package.
    src/input/      Pointer adapter: normalization, arbitration, palm rejection.
    src/theme.css   Design tokens as Tailwind v4 theme variables (@theme): the single source for colors, spacing and type.
packages/
  core/             Document model, schema, validation, geometry, brush, tool controllers, commands, history, editor store.
docs/               architecture.md, features.md, and later performance.md.
```

Folders inside `apps/web` are created when first needed. A folder becomes its own package only once a second app uses it (for example the hooks, once a native app exists).

Internal packages are consumed as TypeScript source (no build step of their own). Package names use the `@handwriting/` scope.

### Dependency rules (enforced in review)

```text
apps/web ──► packages/core
```

- `core` depends on nothing: no React, no DOM, no runtime dependencies. Its `tsconfig` has no `DOM` lib, so DOM usage fails the typecheck.
- Inside `apps/web`:
  - `src/canvas/` imports only from `core`. Colors and sizes come in as parameters. No hard-coded colors, no React.
  - `src/hooks/` imports only from `core` and React. No `window`, `document` or other DOM APIs.
  - Only components and `src/input/` touch browser APIs. Only the app shell reads or writes browser storage.
- Import `core` only through its public entry point (`@handwriting/core`), never from its internal files.

## Architecture rules

- **Input** is normalized into `InkSample` (x, y, time, pressure, and tilt/azimuth/altitude when available) before it reaches `core`.
- **Raw samples are the source of truth.** Smoothed points, paths and bounds are derived, cached per element (`WeakMap` keyed by the element), and never persisted. Stored samples are rounded to a precision far below what a screen or a pen resolves (`docs/architecture.md`, D48).
- **One shared centerline** per element serves rendering, hit-testing and erasing. Never compute geometry differently for one of them.
- **Every document change is a command.** One gesture is one history entry. Undo and redo reuse the original IDs. Cancel restores exactly. History is capped.
- **State** lives in an external store (`subscribe`/`getSnapshot`, read through `useSyncExternalStore` with narrow selectors). Never put per-pointer-sample data into React state.
- **Determinism:** IDs, clock and timers are injected. `core` never calls `Date.now()`, `Math.random()` or `crypto` directly.
- **Units:** the document uses fixed logical units. Visual tolerances (hit radius, eraser size) are defined in screen points and converted with the current zoom.
- **Persisted data** is versioned and validated with limits on import. Corrupt or oversized data is rejected, never trusted.
- **UI strings** live in one central module in `apps/web`. `core` contains values, never labels.
- **Errors** reach the user through the UI (inline message or toast), never `alert()`.

## Performance rules

- The hot path (pointer event → live layer frame) does no allocation-heavy work, no React render and no full-scene redraw.
- The live stroke is incremental: freeze the stable prefix, recompute only the volatile tail each frame.
- Use coalesced pointer events. Use predicted events for rendering only, never for stored data.
- Compute the canvas transform once per gesture or resize, not per event.
- Redraw the static layer only when the committed document or the view changes.
- Back every optimization with a measurement, noted in the PR or in `docs/performance.md`.

## Code conventions

- TypeScript strict, as configured in `tsconfig.base.json`. No `any`, no non-null `!` without a comment explaining why it is safe, no `@ts-ignore` (use `@ts-expect-error` with a reason if unavoidable).
- Only erasable TypeScript syntax: no `enum`, no `namespace`, no parameter properties. Use union types and `as const` objects.
- ES modules, named exports. Default exports only where a tool requires them (for example config files).
- File names in kebab-case. React component files (`.tsx`) in PascalCase, named after the component they export (`DrawingSurface.tsx`); the entry `main.tsx` stays lowercase. Biome enforces both (`useFilenamingConvention`). One main concern per file. Prefer small pure functions over classes, except for controllers with a clear lifecycle.
- Types for data shapes (`type`), `readonly` where data must not be mutated.
- Comments explain _why_, not _what_. No commented-out code, no TODO without context.
- Formatting and import order come from Biome. Never fight the formatter or disable a rule without a comment.
- React: function components, hooks, React 19 APIs. No `useEffect` for derived state. Memoize only when a measurement shows the need.
- Styling: Tailwind utilities plus design tokens. No arbitrary color or spacing values outside the tokens.
- Accessibility: every control has an accessible name, works with the keyboard and shows visible focus. Canvas state changes that matter are announced through a live region.

## Dependencies

- Do not add a dependency without approval. State why, its size, its maintenance status and the alternative without it.
- `core` stays at zero runtime dependencies.
- Pin exact versions. Check current versions and APIs against the official documentation or the npm registry, not from memory.

## Testing

- Vitest (`pnpm test`). Tests sit next to the code as `*.test.ts` and describe behavior (`"erasing the middle of a stroke leaves two fragments"`), not implementation.
- `core` logic is covered by unit tests, including edge cases (empty input, a single sample, degenerate geometry, limits).
- Every bug fix comes with a test that fails before the fix.
- Fixtures are small, readable, built for the square canvas, and live in the package that uses them.
- Inject clock and IDs in tests. No real timers, no snapshot tests of large structures.

## Workflow for AI agents

1. **Orient.** At the start of every session, read this file, `docs/features.md` and `git log --oneline -20`. State the current state and the next step before doing anything.
2. **Plan.** Before any non-trivial change, give a short plan: goal, files, acceptance criteria, risks. Wait for approval.
3. **Stay in scope.** Change only what the agreed step needs. Propose better ideas or follow-ups separately instead of widening the scope silently.
4. **Implement** following the rules above.
5. **Verify.** Run `pnpm verify` (check, typecheck, test and build). For UI changes, also check in the browser. Report failures with their output; never claim a gate passed without running it.
6. **Hand over.** Summarize what changed, how it was verified, open points, and propose a commit message.

Further rules:

- **Never commit, push, tag, or open PRs.** The human owns the git history.
- Mark statements as **fact** (verified, with source), **assumption**, or **recommendation**.
- Explain new concepts briefly with alternatives and trade-offs. Challenge requirements constructively when a simpler option exists.
- Keep docs current with the code in the same change: feature status in `docs/features.md` and in the README checklist (both together), and decisions with a short rationale in `docs/architecture.md`.
- The repository is self-contained. Code, comments, tests, docs and commit messages describe what the code does and why.

## Definition of done

- `pnpm verify` passes.
- New behavior has tests; UI changes were checked in the browser (desktop and, where input matters, iPad).
- No new warnings, no unused code, no debug output.
- Docs are updated, and the change contains no references outside the repository.
