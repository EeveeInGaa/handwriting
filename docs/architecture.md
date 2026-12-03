# Architecture

How the app is structured and why. The binding rules are in `AGENTS.md`. This document explains the structure behind them, records decisions with their rationale, and lists open questions. Keep it in line with the code: when a decision changes, update it here in the same change.

## Overview

A pure TypeScript core holds the document, the geometry and the editing logic. The web app sits around it: it turns browser input into core calls, renders with Canvas 2D and binds the core store to React. The core knows nothing about React, the DOM or the platform, so later hosts (Expo, Tauri) can reuse it unchanged.

## Packages and apps

Internal packages are consumed as TypeScript source, so they have no build step. Vite bundles them with the app. Code becomes its own package only once a second app uses it.

| Path            | Name                | Responsibility                                                                                                                                                                    | May depend on |
| --------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `packages/core` | `@handwriting/core` | Document model, schema, validation, limits, serialization, geometry, monoline brush, tool controllers (pen, eraser, selection), line recognition, commands, history, editor store | nothing       |
| `apps/web`      | `@handwriting/web`  | Vite + React + Tailwind app: pointer adapter, Canvas 2D renderer, headless hooks, UI, design tokens, persistence, wiring                                                          | `core`        |

Inside `apps/web`, the boundaries are kept by folder (see `AGENTS.md`):

| Folder          | Responsibility                                              | May import           |
| --------------- | ----------------------------------------------------------- | -------------------- |
| `src/input/`    | Pointer adapter: normalization, arbitration, palm rejection | `core`, browser APIs |
| `src/canvas/`   | Canvas 2D renderer with a static and a live layer           | `core`               |
| `src/hooks/`    | Headless hooks over the editor store, free of DOM APIs      | `core`, React        |
| `src/theme.css` | Design tokens as Tailwind `@theme` variables                | —                    |

Later hosts: `apps/mobile` (Expo + React Native Skia, reuses `core`; the hooks move into a shared package at that point) and `apps/desktop` (Tauri, wraps the web build).

## Data flow

```text
Pointer events (browser)
  │  apps/web: pointer adapter
  │  arbitration, palm rejection, coalesced and predicted events, screen → document transform
  ▼
InkSample { x, y, time, pressure, tilt / azimuth / altitude when available }
  │  core: active tool controller (pen, eraser, selection)
  ▼
Live state (active stroke, overlays) ─────────────► web canvas: live layer, every frame
  │  gesture ends
  ▼
Command ──► history (one entry per gesture) ──► editor store (new document snapshot)
                                                  │ subscribe / getSnapshot
                                  ┌───────────────┴───────────────┐
                                  ▼                               ▼
                    web hooks (narrow selectors)      web canvas: static layer
                    → UI panels and toolbar           (redrawn only on change)
```

## Document model

- **One square canvas** of 1024 × 1024 document units (`CANVAS_SIZE`). The size is a constant, not a document field. The view scales it to fit and centers it.
- **Elements** are strokes. Each stroke stores its raw input samples and its style (color, width, opacity, smoothing). IDs come from an injected generator and are unique within a document. A sample holds x, y, pressure and a time in milliseconds relative to the first sample of its stroke, plus tilt, azimuth and altitude when the device reports them.
- **Raw samples are the source of truth.** Smoothed points, path data and bounds are derived on demand, cached per element in a `WeakMap`, and never persisted. Because elements are immutable, a changed element is a new object, and the cache invalidates itself.
- **One shared centerline** per element feeds rendering, hit-testing and erasing, so what you see is exactly what you can select and erase.
- **Schema** is versioned, starting at version 1. A document holds `version`, `createdAt`, `updatedAt` (epoch milliseconds, injected clock) and `elements`. Loading validates structure and value ranges and enforces limits (element count, samples per stroke, samples per document, JSON length; see `limits.ts`). Invalid or oversized data is rejected with an error that has a code and the path of the offending value. Validation builds a new object, so unknown fields never reach the document. Serialization is compact JSON and validates first, so its output can always be loaded again.
- Schema v1 is still open for additions (for example the paper background) until the first release or the first stored document, whichever comes first.

## Derived data and clipping

- **Derived data cache:** `createDerivedCache(compute)` wraps a pure function of an element in a `WeakMap` keyed by object identity. Each element is computed once and the entry disappears with the element. This is correct only because elements are immutable. Mutating a cached element would return stale values, so types are `readonly` and code never changes an element in place.
- **Stroke bounds** (`getStrokeBounds`) are the first derived value: all samples, grown by half the stroke width. They are a cheap first test for hit-testing, erasing and redraw regions. The shared centerline will use the same cache once smoothing exists.
- **Clipping:** strokes cannot leave the canvas, so `clipSamples` cuts the raw samples to `CANVAS_BOUNDS` once, when a gesture is committed (the pen controller calls it), not on every render. Each segment is clipped exactly (Liang-Barsky), so a fast stroke that skipped the edge still ends on it. Samples at a cut are interpolated: position, time, pressure, tilt and altitude linearly, azimuth from the nearer sample because it wraps around at 2π.
- **The centerline is clipped, not the ink.** Ink reaches the edge and ends flat there, because the renderer clips what it draws to the canvas. Insetting the centerline by half the stroke width would keep the round cap but leave a gap between ink and edge.
- **A stroke can leave and re-enter.** Clipping therefore returns runs, not one stroke. A run holds the samples of one continuous visible part and keeps the original time axis, so the code that turns a run into a stroke rebases its times to start at zero. One gesture still produces one history entry, which adds every run as its own stroke.

## Input

- The pointer adapter in `apps/web` is the only code that touches pointer events. It normalizes them into `InkSample`s before they reach the core.
- **Arbitration:** exactly one pointer inks at a time. A pen beats touch. Once a pen has drawn, touch stops drawing ("pen-only", can be switched off). Extra contacts (palm, fingers) never cancel the active stroke.
- **Coalesced events** provide the full sample rate. **Predicted events** shorten perceived latency, but they are rendered only and never stored.
- The screen-to-document transform is computed once per gesture or resize, not per event.
- Tolerances (hit radius, eraser size) are defined in screen points and converted to document units with the current zoom.

## Rendering

- **Canvas 2D with `Path2D`**, split into two stacked canvases:
  - **Static layer:** paper background and committed strokes. Redrawn only when the document or the view changes.
  - **Live layer:** the active stroke and overlays (selection, hover preview). Redrawn every animation frame while something is active.
- **The live stroke is incremental:** the stable prefix is frozen, and only the volatile tail (smoothing window, endpoint correction, predicted points) is recomputed each frame. The cost per frame stays constant, independent of the stroke length.
- The renderer receives colors and sizes as parameters. It reads no CSS and hard-codes no colors.

## State and history

- The editor store is a small external store (`subscribe` / `getSnapshot`). React reads it with `useSyncExternalStore` and narrow selectors, so a change re-renders only the components that use the changed slice.
- Pointer samples never go through React state.
- Every document change is a command with `apply` and `revert`. One gesture produces one history entry. Undo and redo reuse the original IDs. Canceling a gesture restores the exact previous state. History is capped.
- Clock, timers and the ID generator are injected, which keeps the core deterministic in tests.

## Persistence

- Tool preferences are stored in `localStorage`.
- Document autosave (optional feature): debounced, never during an active gesture, with a size limit. Data is validated when it is loaded.
- No network access of any kind.

## UI and styling

- Tailwind CSS v4. Design tokens live in `apps/web/src/theme.css` as `@theme` variables and are the only source for colors, spacing and type. The app reads the resolved values it passes to the renderer.
- UI strings are collected in one module in `apps/web`. The core holds values, never labels.
- Calm, minimal UI: a small toolbar, with settings in panels.
- Accessible from the start: keyboard operation, visible focus, accessible names, a live region for important canvas changes.

## Tooling

- pnpm workspaces. Node and pnpm versions are pinned (`.node-version`, `packageManager`).
- TypeScript in strict mode with only erasable syntax. The base config includes no DOM types: only `apps/web` adds them, so `core` cannot use the DOM by accident.
- `pnpm verify` runs every quality gate that exists (currently `check`, `typecheck` and `test`; `build` joins once it exists).
- Biome for linting and formatting.
- Each tool is added when it is first needed: Vitest with the first tests, Vite and Tailwind with the first UI, Playwright, GitHub Actions and GitHub Pages at the end.

## Decisions

| #   | Decision                                                                                                                                                                                      | Rationale                                                                                                                                                                                                                                                                                 | Alternatives considered                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | One square canvas with a fixed logical size that fits the available space                                                                                                                     | Simple mental model. Zoom covers detail work.                                                                                                                                                                                                                                             | Infinite canvas (much more complex), free page sizes                                                                                     |
| D2  | Zoom and pan (pinch, ⌘/Ctrl + scroll, "fit")                                                                                                                                                  | Precise handwriting needs detail zoom.                                                                                                                                                                                                                                                    | Fixed scale                                                                                                                              |
| D3  | Monoline brush only (constant width, own smoothing). Pressure and tilt are still captured and stored.                                                                                         | Keeps the scope small. Stored samples keep future brushes possible.                                                                                                                                                                                                                       | Pressure-sensitive brushes now                                                                                                           |
| D4  | Canvas 2D (`Path2D`) with a static and a live layer                                                                                                                                           | No dependency, fast start, works under a strict CSP, fast enough for this use case.                                                                                                                                                                                                       | WebGL/WASM renderers (larger, slower to load), SVG (slow with many strokes)                                                              |
| D5  | Preferences and the document stored in `localStorage`                                                                                                                                         | Visitors find their drawing again with minimal effort.                                                                                                                                                                                                                                    | IndexedDB (more effort, not needed at this data size)                                                                                    |
| D6  | No export in the first version. SVG/PNG later, built from the path data.                                                                                                                      | Focus on the drawing experience.                                                                                                                                                                                                                                                          | —                                                                                                                                        |
| D7  | UI and docs in English, strings collected centrally                                                                                                                                           | International audience. Ready for translation.                                                                                                                                                                                                                                            | —                                                                                                                                        |
| D8  | pnpm workspaces, strict TypeScript, React 19, Vite, Tailwind CSS v4, Biome, Vitest. Each tool is added when it is first needed.                                                               | Modern, lean toolchain. Nothing installed before it is used.                                                                                                                                                                                                                              | ESLint + Prettier (more config, slower)                                                                                                  |
| D9  | Own external store with narrow selectors, no React state per pointer sample                                                                                                                   | Performance and a clear data flow.                                                                                                                                                                                                                                                        | Zustand or Redux (extra dependency for a small store)                                                                                    |
| D10 | Internal packages consumed as TypeScript source                                                                                                                                               | No build step per package. Fast feedback.                                                                                                                                                                                                                                                 | TypeScript project references with declaration output                                                                                    |
| D11 | Design tokens as Tailwind `@theme` variables inside `apps/web`                                                                                                                                | One source for styling, no generator step. A separate package only pays off once a second consumer exists.                                                                                                                                                                                | Tokens in TypeScript generated into CSS                                                                                                  |
| D12 | No license (all rights reserved). The human author makes all commits (Conventional Commits). AI agents propose commit messages.                                                               | Showcase project, not intended for reuse or outside contributions.                                                                                                                                                                                                                        | MIT                                                                                                                                      |
| D13 | Only `core` is a package. Renderer, hooks and input live as folders in `apps/web`; code becomes a package once a second app uses it.                                                          | Each extra package costs config and indirection. `core` earns it: its DOM-free `tsconfig` makes the platform boundary a compiler rule. The other parts have a single consumer; the renderer will stay web-only, and the DOM-free hooks can move into a package when a native app arrives. | Separate packages for renderer and hooks from the start                                                                                  |
| D14 | The canvas is a fixed 1024 × 1024 unit square, stored nowhere in the document. Loading validates data into a new object and returns a result with an error code and path instead of throwing. | A stored size would either be ignored or allow sizes the app does not support, so a different size means a new schema version. Results let the UI show the error inline. Validation without a library keeps `core` free of dependencies.                                                  | A `size` field in the document, a schema library such as Zod (runtime dependency)                                                        |
| D15 | Clip stroke centerlines exactly at the canvas edge and return runs. Derived values are cached per element identity (`WeakMap`), starting with the stroke bounds.                              | The edge is a hard, visible limit, and clipping the stored samples keeps every later feature (hit-testing, erasing, selection) inside the canvas without extra checks. Identity caching needs no invalidation logic because elements are immutable.                                       | Inset by half the width (ink never touches the edge), clip only while drawing, a cache keyed by element id (needs explicit invalidation) |

## Open questions

- **Partially erased fragments:** keep their exact visible shape by storing the visible centerline as samples with smoothing off ("baked" fragments). To be confirmed when the eraser is built.
- **Limit values:** the document limits are estimates based on the size of serialized samples. Confirm them with measurements when autosave and the stress fixture exist.
