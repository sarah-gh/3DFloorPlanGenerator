# Architecture

## Layers

Dependencies point one way only:

```text
features/ ──▶ stores/ ──▶ core/
    │                       ▲
    └───────────────────────┘
```

- **`core/`** is plain TypeScript. It must not import Vue, Pinia or Three.js. Everything here
  is unit-tested.
- **`stores/`** hold application state in Pinia and wrap `core/` for the UI.
- **`features/`** are the parts of the app the user sees (2D editor, 3D viewer, catalog,
  inspector, project menu). A feature may use `core/`, `stores/` and `ui/`, but not another
  feature's internals.
- **`ui/`** holds generic components with no knowledge of houses.
- **`legacy/`** is the previous editor. Nothing new may import from it. It is deleted once
  the new editor covers its features.

## The project document

`core/model/types.ts` defines the document. Its main rules:

- **Units.** Lengths are centimeters, angles are degrees. Unit conversion happens only at
  the UI edge (`core/units`).
- **Plan space.** x grows right, y grows down. The 3D viewer maps plan (x, y) to world
  (x, z), with y as elevation.
- **The wall graph.** Walls connect `WallNode`s. Connected walls share a node, so moving a
  corner moves every wall on it. Drawing a wall that ends on another wall splits that wall,
  which keeps T-junctions connected for room detection.
- **Openings belong to walls.** A door or window stores its wall id and its offset along that
  wall, so it moves with the wall and can never float free.
- **Two faces per wall.** Each wall has a `left` and a `right` finish (seen from start to
  end), so interior and exterior faces, or two rooms on either side, get different colors.
- **Only authored data is stored.** Room polygons, wall outlines with mitred corners and roof
  meshes are derived from the walls and recomputed. A `Room` stores only user data (name,
  floor, ceiling) plus an anchor point used to match it to a derived polygon.
- **Records by id.** Collections are `Record<Id, T>` for stable ids and O(1) lookups.
- **Versioned files.** `schemaVersion` is checked by `parseProject`. When the schema changes,
  add a migration there.

## Changes and undo

The project is immutable. Every edit goes through `useProjectStore().change(label, recipe)`
(or `changeLevel`), where `recipe` mutates an Immer draft, usually by calling functions from
`core/operations`. `core/history` records Immer patches for undo and redo.

Gestures that change the document continuously (dragging a corner, resizing a wall) use a
transaction:

```ts
project.begin('Move corner')
// on every pointer move:
project.changeLevel('Move corner', levelId, (level) => moveNode(level, nodeId, point))
// on pointer up:
project.commit() // one undo step
// on Escape:
project.cancel() // reverts the whole drag
```

UI state that is not part of the house (active tool, view layout, snapping, selection) lives
in `stores/editor.ts` and `stores/selection.ts` and is never saved in the project file.

## Assets

Models and textures are static files in `public/assets/` and are loaded by URL at runtime,
so they are not bundled into the JavaScript. The Blender scripts in `tools/blender/` will
normalize models (meters, origin at floor center, facing +z, Draco compression) and render
catalog thumbnails.
