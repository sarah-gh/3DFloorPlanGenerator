# House Designer

Design a house in 2D and see it in 3D: walls, doors and windows, rooms, roofs, materials and
furniture. The goal is a build mode in the spirit of life-simulation games, with a precise
2D plan editor next to the 3D view.

> **Status:** being rebuilt. The new 2D editor is the main screen. The 3D view, materials,
> furniture, roofs and multiple levels come next. The old editor is still at `/legacy`.
> See [docs/architecture.md](docs/architecture.md).

## Using the editor

| Key                 | Action                                      |
| ------------------- | ------------------------------------------- |
| `V`                 | Select and move                             |
| `R`                 | Room: drag a rectangle of walls             |
| `W`                 | Wall: click corner by corner; type a length |
| `D` / `N` / `A`     | Door / window / arch: click on a wall       |
| `M`                 | Measure                                     |
| `Delete`            | Delete the selection                        |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo                                 |
| `Ctrl+S` / `Ctrl+O` | Save / open a `.house.json` file            |
| `F`, `+`, `-`       | Fit, zoom in, zoom out                      |
| `G`                 | Toggle grid snapping                        |
| `Alt` (held)        | Draw without snapping                       |
| `Space` + drag      | Pan (or middle mouse button)                |

The project is also saved in the browser automatically.

## Getting started

Requires Node.js 20.19 or later.

```bash
npm install
npm run dev        # http://localhost:4000
```

| Script              | What it does                     |
| ------------------- | -------------------------------- |
| `npm run dev`       | Development server               |
| `npm run build`     | Typecheck, then production build |
| `npm run typecheck` | TypeScript check only            |
| `npm run lint`      | ESLint                           |
| `npm run format`    | Prettier                         |
| `npm test`          | Unit tests (Vitest)              |

## Project layout

```text
src/
  app/          entry point, root component, router
  core/         pure TypeScript: no Vue, no Three.js
    model/      project document types, defaults, factories, file format
    geometry/   vectors, segments, polygons
    plan/       derived geometry: rooms, wall outlines, snapping, hit testing
    operations/ edits to the document (walls, openings, ...)
    history/    undo/redo
    units/      metric and imperial lengths
  stores/       Pinia stores: project, editor, selection
  features/     workspace, editor2d, inspector, project (viewer3d and catalog later)
  ui/           shared UI components
  legacy/       the old editor, kept running until it is replaced
public/assets/  3D models and textures, served as static files
tools/blender/  asset pipeline scripts
docs/           architecture notes
```
