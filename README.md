# Handwriting

A fun little browser app to paint and write. It runs best on a tablet or a desktop.

## Stack

- React
- Typescript
- Vite
- Biome
- pnpm workspace
- Tailwind
- Vitest

## Features

Details, priorities and status: [docs/features.md](docs/features.md).

**Drawing**

- [x] Preset colors
- [ ] Custom colors (HSV picker and hex)
- [x] Line widths
- [x] Smoothing presets (off, light, medium, strong)
- [x] Opacity presets
- [x] Straight line on hold
- [x] Straight-line ends snap to stroke ends
- [x] Pressure and tilt capture

**Eraser**

- [x] Eraser sizes
- [x] Whole-line and partial erasing

**Selection**

- [x] Tap to select a stroke
- [x] Lasso and rectangle selection
- [x] Move and delete
- [x] Select all and deselect
- [x] Duplicate, copy and paste
- [x] Edit style of the selection
- [x] Rotate and scale with handles
- [x] Edit the ends of a straight line
- [x] Mirror horizontally and vertically
- [x] Action bar at the selection

**Canvas**

- [x] Square canvas, centered and scaled to fit
- [x] Strokes clipped exactly to the canvas
- [x] Palm rejection (pen beats touch, pen-only mode)
- [x] Paper backgrounds (blank, lines, square grid, dot grid) and paper color
- [x] Zoom and pan (pinch, ⌘/Ctrl + scroll, fit)
- [x] Snap to grid

**General**

- [x] Undo and redo (shortcuts, two- and three-finger tap)
- [x] Clear canvas, with undo
- [x] Preferences saved locally
- [x] Desktop shortcuts and tool keys (single keys can be switched off)
- [x] Shortcut list
- [x] Screen reader announcements and canvas description
- [ ] Hold a key to erase temporarily
- [x] Left-handed mode
- [x] Tool panels that stay open while drawing
- [x] Hover preview of brush tip and eraser
- [ ] Empty state hint
- [x] Info panel and performance HUD
- [ ] Document autosave
- [ ] Stylus eraser tip switches to the eraser
- [ ] Export as SVG and PNG

**Platforms**

- [ ] Web (desktop browsers, iPad Safari)
- [ ] iPad and iPhone app (Expo)
- [ ] Desktop app (Tauri)

## Working with AI

I build this project in collaboration with AI agents. I make the decisions on scope, architecture and design, and I write and refine code myself. Some core logic was first explored in an earlier private prototype, which is why several larger commits may arrive in quick succession.

The agents follow a written contract, [AGENTS.md](AGENTS.md). We plan each step together: the agent proposes, I question and adjust, and then one of us or both implement it. The agents also act as a second perspective that challenges my ideas.

I review every change and approve nothing I don't understand. Every commit is mine. Working with agents this way speeds up development while keeping quality and understanding high. Features and architecture might change over time.
