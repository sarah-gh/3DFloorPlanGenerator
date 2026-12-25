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
- **`features/`** are the parts of the app the user sees. A feature may use `core/`, `stores/`
  and `ui/`. Only `workspace/` (the screen layout) puts features together.
  - `workspace/`: the main screen, its bars and the keyboard shortcuts
  - `editor2d/`: the SVG plan editor, its layers and its tools
  - `inspector/`: the panel that edits the selection
  - `project/`: saving, opening, autosave, the sample house
  - `viewer3d/`: the Three.js view, built from the document
  - `catalog/`: coming in a later phase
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

## Derived plan geometry (`core/plan`)

Computed from a level, never stored, and recomputed on every change (`stores/plan.ts`):

- `rooms.ts`: rooms are the enclosed faces of the wall graph, found by walking each face
  of the planar graph. Dead-end walls are ignored. Each face is matched to its `Room` record
  by the record's anchor point.
- `wallOutline.ts`: the footprint of each thick wall, with mitred corners where walls meet.
- `wallSides.ts`: which room is on each face of each wall, so a face without its own finish
  gets the inside or outside default.
- `snap.ts`: snapping for tools (corner, wall, angle, alignment, grid, in that order).
- `hitTest.ts`: what lies under the pointer.
- `roofShape.ts`: roof surfaces from a building outline. Flat roofs follow the outline;
  gable, hip and shed roofs are built over the outline's bounding rectangle, so on an L- or
  T-shaped house they cover the whole rectangle.

## The 2D editor (`features/editor2d`)

`PlanEditor.vue` owns the viewport (pan and zoom) and forwards pointer and key events to the
active tool. Each tool is one file in `tools/` implementing `PlanTool` (`tools/types.ts`): it
reacts to pointer events, edits the project through the store, and describes its previews as
an `Overlay`, which `OverlayLayer.vue` draws. Tools never draw directly, so a new tool is one
new file plus one line in `tools/index.ts`.

The SVG layers in `layers/` draw the plan in plan units (cm) inside one transformed group;
text and strokes are sized in screen pixels with `px()` and `vector-effect`.

The background picture (`project.background`) is drawn by `BackgroundLayer.vue` under the
walls. The calibrate tool rescales it with `calibrateBackground` in `core/operations`.

## The 3D view (`features/viewer3d`)

- `build/` turns the document into Three.js objects and knows nothing about the camera.
  `buildHouse.ts` makes one mesh per wall (full height and a cut-down copy), one per floor
  and ceiling, procedural door and window models (`openingModels.ts`) and the roofs.
  Wall meshes are built directly rather than with CSG: each face is split into strips at the
  opening edges, and the openings get reveals. Material groups follow `WALL_SLOTS` (left
  face, right face, top and ends), so each face gets its own finish. Every mesh carries a
  `PickTag` (`userData.pick`) naming the wall, opening or room it stands for.
- `engine/ViewerEngine.ts` owns the renderer, lights, camera controls, picking and the
  selection highlight. It renders only when something changed.
- `engine/wallDisplay.ts` decides per wall, from the camera, which version to show in
  cutaway mode, and when the roof and ceilings are visible.
- `Viewer3D.vue` rebuilds the model on the next frame after any document change and keeps
  the selection in step with the 2D editor.

Units: the document is in centimeters; the 3D root group is scaled by 0.01 so the scene is in
meters.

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
