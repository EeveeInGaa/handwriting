# Features

Scope, priority and status of every feature, with the details an implementation needs. The README shows the same features as a short checklist for visitors. Whenever a status changes, update both in the same change.

**Priority:** Must = first usable version · Should = complete version · Could = optional, if time allows
**Status:** Planned · In progress · Done

## Drawing

| Feature                   | Priority | Status  | Notes                                                                                      |
| ------------------------- | -------- | ------- | ------------------------------------------------------------------------------------------ |
| Preset colors             | Must     | Planned | Small curated palette from the design tokens.                                              |
| Custom colors             | Should   | Planned | HSV picker with hex input. At most 24 custom colors, persisted.                            |
| Line widths               | Must     | Planned | 4–5 presets, defined in document units.                                                    |
| Smoothing presets         | Must     | Planned | Off, light, medium, strong. Default: light. Lives in the pen panel.                        |
| Opacity presets           | Should   | Planned | Applied to the whole path at once. Overlapping segments of one stroke do not darken.       |
| Straight line on hold     | Should   | Planned | Holding still for about 450 ms turns the current stroke into a straight line.              |
| Capture pressure and tilt | Should   | Planned | Stored with every sample and shown live in the info panel. Not used by the monoline brush. |

## Eraser

| Feature                      | Priority | Status  | Notes                                                                                                                            |
| ---------------------------- | -------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Eraser sizes                 | Must     | Planned | Defined in screen points, so they feel the same at every zoom level.                                                             |
| Whole-line and partial modes | Must     | Planned | Whole-line removes every stroke it touches. Partial cuts strokes and keeps the remaining fragments in their exact visible shape. |

## Selection

| Feature                            | Priority | Status  | Notes                                               |
| ---------------------------------- | -------- | ------- | --------------------------------------------------- |
| Tap to select a stroke             | Must     | Planned | Uses the same centerline as rendering and erasing.  |
| Lasso selection                    | Must     | Planned |                                                     |
| Rectangle selection                | Should   | Planned |                                                     |
| Move and delete                    | Must     | Planned |                                                     |
| Select all, deselect               | Should   | Planned | ⌘A / Ctrl+A selects all, Escape deselects.          |
| Duplicate, copy and paste          | Should   | Planned | In-app clipboard only, no system clipboard.         |
| Edit style of the selection        | Should   | Planned | Shows a "mixed" state when selected strokes differ. |
| Rotate and scale with handles      | Should   | Planned |                                                     |
| Mirror horizontally and vertically | Could    | Planned |                                                     |

## Canvas

| Feature           | Priority | Status      | Notes                                                                                                                                                                                       |
| ----------------- | -------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Square canvas     | Must     | Done        | Fixed logical size, centered in the viewport, scaled to fit.                                                                                                                                |
| Exact clipping    | Must     | Done        | Strokes cannot leave the canvas.                                                                                                                                                            |
| Palm rejection    | Must     | In progress | One active ink pointer at a time. Pen beats touch. Pen-only drawing turns on after the first pen stroke and can be switched off. Done except the switch, which comes with the pen settings. |
| Paper backgrounds | Should   | Planned     | Blank, lines, square grid, dot grid. Adjustable paper color.                                                                                                                                |
| Zoom and pan      | Should   | Planned     | Pinch, ⌘/Ctrl + scroll, and a "fit" button.                                                                                                                                                 |
| Snap to grid      | Could    | Planned     | Only for straight-line endpoints and for moving a selection.                                                                                                                                |

## General

| Feature                      | Priority | Status      | Notes                                                                                                                                                                                                               |
| ---------------------------- | -------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Undo and redo                | Must     | In progress | One history entry per gesture. ⌘Z / ⇧⌘Z (Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y), two-finger tap to undo, three-finger tap to redo. Buttons on the right of the canvas. Done except confirming the finger taps on an iPad. |
| Clear canvas                 | Must     | Done        | Undoable. Shows a short "Cleared · Undo" hint. Does nothing on an empty canvas.                                                                                                                                     |
| Persist preferences          | Must     | Planned     | Tool settings in `localStorage`.                                                                                                                                                                                    |
| Desktop shortcuts            | Must     | In progress | Undo/redo, tool keys (for example P, E, S). Undo and redo work; tool keys come with the tools.                                                                                                                      |
| Hold to erase temporarily    | Should   | Planned     | Holding a key switches to the eraser until it is released.                                                                                                                                                          |
| Hover preview                | Should   | Planned     | Shows the brush tip or eraser outline under a hovering pen or the mouse.                                                                                                                                            |
| Empty state                  | Should   | Planned     | Short hint on an empty canvas.                                                                                                                                                                                      |
| Info panel / performance HUD | Should   | Planned     | Strokes, samples, document size, latency, FPS, live pressure and tilt, created and edited times.                                                                                                                    |
| Autosave document            | Could    | Planned     | Debounced, never during an active gesture, with a size limit.                                                                                                                                                       |
| Tablet eraser tip            | Could    | Planned     | The eraser end of a stylus switches to the eraser automatically.                                                                                                                                                    |
| Export SVG and PNG           | Could    | Planned     | Later. Built from the same path data as rendering.                                                                                                                                                                  |

## Platforms

| Platform                                      | Status      | Notes                                        |
| --------------------------------------------- | ----------- | -------------------------------------------- |
| Web (desktop browsers, iPad Safari)           | In progress | Primary target.                              |
| iPad and iPhone app (Expo, React Native Skia) | Planned     | Later. Reuses `core` and the headless hooks. |
| Desktop app (Tauri)                           | Planned     | Later. Wraps the web build.                  |

## Out of scope

Additional brush types, layers, collaboration, sync, the system clipboard, an infinite canvas.
