# Features

Scope, priority and status of every feature, with the details an implementation needs. The README shows the same features as a short checklist for visitors. Whenever a status changes, update both in the same change.

**Priority:** Must = first usable version · Should = complete version · Could = optional, if time allows
**Status:** Planned · In progress · Done

## Drawing

| Feature                       | Priority | Status  | Notes                                                                                                                                                                                                                                                                                         |
| ----------------------------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preset colors                 | Must     | Done    | Eight colors from the design tokens: graphite, red, orange, yellow, green, cyan, blue, violet. Graphite is the default.                                                                                                                                                                       |
| Custom colors                 | Should   | Planned | HSV picker with hex input. At most 24 custom colors, persisted.                                                                                                                                                                                                                               |
| Line widths                   | Must     | Done    | Five presets in document units: 2, 4, 8, 14, 24. Default 4.                                                                                                                                                                                                                                   |
| Smoothing presets             | Must     | Done    | Off, light, medium, strong. Default: light. Lives in the pen panel.                                                                                                                                                                                                                           |
| Opacity presets               | Should   | Done    | 100, 75, 50 and 25 percent. Applied to the whole path at once. Overlapping segments of one stroke do not darken.                                                                                                                                                                              |
| Straight line on hold         | Should   | Done    | Holding the pen within 4 screen points for 450 ms turns the stroke into a straight line from its start; until the lift, the end follows the pen. Within 4° of a multiple of 45° the line snaps onto it. Strokes whose ends are less than 16 screen points apart stay as drawn. One undo step. |
| Snap line ends to stroke ends | Could    | Done    | Both ends of a straight line snap to the end of another stroke within 8 screen points, before the grid and the angle. A ring marks where the end snapped to.                                                                                                                                  |
| Capture pressure and tilt     | Should   | Planned | Stored with every sample and shown live in the info panel. Not used by the monoline brush.                                                                                                                                                                                                    |

## Eraser

| Feature                      | Priority | Status | Notes                                                                                                                            |
| ---------------------------- | -------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Eraser sizes                 | Must     | Done   | Four diameters in screen points (8, 16, 32, 64; default 16), so they feel the same at every zoom level.                          |
| Whole-line and partial modes | Must     | Done   | Whole-line removes every stroke it touches. Partial cuts strokes and keeps the remaining fragments in their exact visible shape. |

## Selection

| Feature                            | Priority | Status | Notes                                                                                                                                                                                                                                                   |
| ---------------------------------- | -------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tap to select a stroke             | Must     | Done   | Uses the same centerline as rendering and erasing. Hits within 8 screen points of the ink; a tap on empty paper deselects.                                                                                                                              |
| Lasso selection                    | Must     | Done   | Selects every stroke that the lasso reaches: a stroke with any part inside it is selected whole, so everything caught moves together.                                                                                                                   |
| Rectangle selection                | Should   | Done   | Same rule as the lasso. Lasso or rectangle is chosen in the selection panel.                                                                                                                                                                            |
| Move and delete                    | Must     | Done   | Drag inside the selection to move it; it stops at the canvas edge. Delete or Backspace, or the delete button beside the canvas. Each is one undo step.                                                                                                  |
| Select all, deselect               | Should   | Done   | ⌘A / Ctrl+A selects all and picks the selection tool, Escape deselects. Picking another tool deselects too.                                                                                                                                             |
| Duplicate, copy and paste          | Should   | Done   | ⌘D/⌘C/⌘X/⌘V (Ctrl elsewhere) or the selection panel. Copies sit 16 units down and right and are selected; pasting again cascades. In-app clipboard only.                                                                                                |
| Edit style of the selection        | Should   | Done   | Color, width and opacity in the selection panel; a property the strokes do not share shows "Mixed" and no choice. Smoothing stays as drawn.                                                                                                             |
| Rotate and scale with handles      | Should   | Done   | Corner handles scale in proportion around the opposite corner, the width with it; the handle on a stem rotates around the middle and snaps to quarter turns within 4°. Both stop at the canvas edge; scaling also stops at 8 units. One undo step each. |
| Mirror horizontally and vertically | Could    | Done   | In the selection panel. Mirrors in place, pen angles included; one undo step.                                                                                                                                                                           |
| Action bar at the selection        | Should   | Done   | Duplicate, delete, color, flip and "More" (opens the selection panel) above the frame, or below it without room. Hidden during a gesture. Works with fingers in pen-only mode and keeps the focus where it is.                                          |

## Canvas

| Feature           | Priority | Status | Notes                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------- | -------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Square canvas     | Must     | Done   | Fixed logical size, centered in the viewport, scaled to fit.                                                                                                                                                                                                                                                                                                             |
| Exact clipping    | Must     | Done   | Strokes cannot leave the canvas.                                                                                                                                                                                                                                                                                                                                         |
| Palm rejection    | Must     | Done   | One active ink pointer at a time. Pen beats touch. Pen-only drawing turns on after the first pen stroke and can be switched off in the pen panel. The switch appears only on devices where a pen has been used.                                                                                                                                                          |
| Paper backgrounds | Should   | Done   | Blank, lines, square grid or dot grid, 32 units apart, and five light paper colors (ivory, white, cream, gray, blue) in the paper panel beside the canvas actions. The paper belongs to the page: each change is one undo step, and clearing keeps it.                                                                                                                   |
| Zoom and pan      | Should   | Done   | From fit up to 8×, inside the square paper, which always stays filled with canvas. Pinch with two fingers; with pen-only on, one finger pans too. ⌘/Ctrl + scroll (and a trackpad pinch) zooms around the cursor, scrolling alone pans. ⌘+ / ⌘− zoom around the middle, ⌘0 or the "Fit page" button shows the whole page. Never during a gesture; the view is not saved. |
| Snap to grid      | Could    | Done   | Only for straight-line ends and for moving a selection, within 8 screen points, and only to the grid the paper shows: grid crossings on squares and dots, rows on lines, nothing on blank paper. A moving selection snaps the nearer edge of its ink per axis.                                                                                                           |

## General

| Feature                      | Priority | Status  | Notes                                                                                                                                                                                                   |
| ---------------------------- | -------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Undo and redo                | Must     | Done    | One history entry per gesture. ⌘Z / ⇧⌘Z (Ctrl+Z / Ctrl+Shift+Z or Ctrl+Y), two-finger tap to undo, three-finger tap to redo, anywhere in the app. Buttons on the right of the canvas.                   |
| Clear canvas                 | Must     | Done    | Undoable. Shows a short "Cleared · Undo" hint. Does nothing on an empty canvas.                                                                                                                         |
| Persist preferences          | Must     | Done    | Pen style and pen-only in `localStorage`, versioned and validated. Corrupt data falls back to the defaults.                                                                                             |
| Desktop shortcuts            | Must     | Done    | Undo/redo, P (pen), E (eraser), S (selection), ⌘A / Ctrl+A, Escape, Delete and Backspace, ⌘+ / ⌘− / ⌘0 (Ctrl elsewhere) for zoom.                                                                       |
| Hold to erase temporarily    | Should   | Planned | Holding a key switches to the eraser until it is released.                                                                                                                                              |
| Hover preview                | Should   | Done    | Shows the brush tip (color, opacity, width) or eraser outline under a hovering pen or the mouse, in place of the system cursor. Pen hover needs a device that reports it (on iPad: Apple Pencil hover). |
| Empty state                  | Should   | Planned | Short hint on an empty canvas.                                                                                                                                                                          |
| Left-handed mode             | Should   | Done    | Writing hand left or right in the pen panel. Tools, panels and hints move to the side of the free hand.                                                                                                 |
| Suggest the writing hand     | Could    | Planned | Offer to switch the writing hand when the pen's tilt suggests the other hand.                                                                                                                           |
| Info panel / performance HUD | Should   | Planned | Strokes, samples, document size, latency, FPS, live pressure and tilt, created and edited times.                                                                                                        |
| Autosave document            | Could    | Planned | Debounced, never during an active gesture, with a size limit.                                                                                                                                           |
| Tablet eraser tip            | Could    | Planned | The eraser end of a stylus switches to the eraser automatically.                                                                                                                                        |
| Export SVG and PNG           | Could    | Planned | Later. Built from the same path data as rendering.                                                                                                                                                      |

## Platforms

| Platform                                      | Status      | Notes                                        |
| --------------------------------------------- | ----------- | -------------------------------------------- |
| Web (desktop browsers, iPad Safari)           | In progress | Primary target.                              |
| iPad and iPhone app (Expo, React Native Skia) | Planned     | Later. Reuses `core` and the headless hooks. |
| Desktop app (Tauri)                           | Planned     | Later. Wraps the web build.                  |

## Out of scope

Additional brush types, layers, collaboration, sync, the system clipboard, an infinite canvas.
