# House Designer

Design a house in 2D and see it in 3D: walls, doors and windows, rooms, roofs, materials and
furniture. The goal is a build mode in the spirit of life-simulation games, with a precise
2D plan editor next to the 3D view.

> **Status:** being rebuilt. The 2D plan editor, the 3D view (walls, doors and windows,
> floors, ceilings, roofs, cutaway) and painting with real materials work. Furniture,
> multiple levels and the exterior come next. The old editor is still at `/legacy`.
> See [docs/architecture.md](docs/architecture.md).

## Using the editor

| Key                 | Action                                      |
| ------------------- | ------------------------------------------- |
| `V`                 | Select and move                             |
| `R`                 | Room: drag a rectangle of walls             |
| `W`                 | Wall: click corner by corner; type a length |
| `D` / `N` / `A`     | Door / window / arch: click on a wall       |
| `M`                 | Measure                                     |
| `P`                 | Paint walls, floors and the roof            |
| `Delete`            | Delete the selection                        |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo                                 |
| `Ctrl+S` / `Ctrl+O` | Save / open a `.house.json` file            |
| `F`, `+`, `-`       | Fit, zoom in, zoom out                      |
| `G`                 | Toggle grid snapping                        |
| `1` / `2` / `3`     | Plan only / plan and 3D side by side / 3D   |
| `Alt` (held)        | Draw without snapping                       |
| `Space` + drag      | Pan (or middle mouse button)                |

In the 3D view, drag to orbit, right-drag to pan, scroll to zoom and click to select. The
toolbar switches between **Walls up**, **Cutaway** (walls between the camera and the rooms
are cut down) and **Walls down**, and shows or hides the roof.

**Paint** (`P`, or the brush in the 3D toolbar) works in both views: hover a wall face,
floor or roof to preview the finish, click to paint it, `Shift`+click to paint every wall of
the room (or the whole outside), `Alt`+click to pick up a finish. The panel on the right
holds the materials, colors and recent finishes. With nothing selected, the inspector also
offers whole-house styles.

To trace an existing plan, open the inspector with nothing selected, add a **Background
picture**, press **Calibrate**, click both ends of a line whose real length you know, type
that length and press Enter.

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
    materials/  material catalog, color palette, house styles
    geometry/   vectors, segments, polygons
    plan/       derived geometry: rooms, wall outlines, snapping, hit testing
    operations/ edits to the document (walls, openings, ...)
    history/    undo/redo
    units/      metric and imperial lengths
  stores/       Pinia stores: project, editor, selection
  features/     workspace, editor2d, viewer3d, materials, inspector, project
  ui/           shared UI components
  legacy/       the old editor, kept running until it is replaced
public/assets/  3D models and textures, served as static files
tools/assets/   scripts that download assets (Poly Haven textures)
tools/blender/  Blender scripts that prepare assets
docs/           architecture notes
```

## Asset credits

Material textures are from [Poly Haven](https://polyhaven.com) and are
[CC0](https://polyhaven.com/license). Each texture's name, authors and source page are in
[public/assets/textures/polyhaven/credits.json](public/assets/textures/polyhaven/credits.json).
