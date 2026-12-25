# House Designer

Design a house in 2D and see it in 3D: walls, doors and windows, rooms, roofs, materials and
furniture. The goal is a build mode in the spirit of life-simulation games, with a precise
2D plan editor next to the 3D view.

> **Status:** being rebuilt. The new foundation (data model, geometry, undo/redo) is in
> `src/core` and `src/stores`. The old editor still runs from `src/legacy` until the new
> 2D editor and 3D viewer replace it. See [docs/architecture.md](docs/architecture.md).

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
    operations/ edits to the document (walls, openings, ...)
    history/    undo/redo
    units/      metric and imperial lengths
  stores/       Pinia stores: project, editor, selection
  features/     editor2d, viewer3d, catalog, inspector, project
  ui/           shared UI components
  legacy/       the old editor, kept running until it is replaced
public/assets/  3D models and textures, served as static files
tools/blender/  asset pipeline scripts
docs/           architecture notes
```
