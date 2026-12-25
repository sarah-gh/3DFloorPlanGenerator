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
  - `materials/`: material swatches, pickers and the paint panel
  - `furniture/`: the furniture catalog panel and model loading
  - `export/`: plan and 3D pictures, and the printable PDF
  - `help/`: the welcome guide and the keyboard shortcuts list
- **`ui/`** holds generic components with no knowledge of houses.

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
- **Levels.** `project.levelOrder` lists the floors bottom to top. A level's `elevation`
  is the elevation of the level below plus that level's wall height (`restackLevels` in
  `core/operations/levels.ts` keeps it so). Each level has its own walls, rooms, furniture,
  stairs and outdoor areas. Stairs belong to the level they start on and climb to the next
  one (`storeyHeight`).
- **Fences are walls** of kind `fence`: they share the wall graph and tools, but room and
  outline detection leave them out (`prunedWallIds` in `core/plan/rooms.ts`), and doors and
  furniture ignore them.
- **Outdoor areas** (`GroundArea`) are free polygons, stored clockwise on screen, with one
  finish from the `ground` materials.
- **Records by id.** Collections are `Record<Id, T>` for stable ids and O(1) lookups.
- **Versioned files.** `schemaVersion` is checked by `parseProject`. When the schema changes,
  add a migration there.

## Materials and painting

`core/materials/catalog.ts` lists every material: its name, category, which surfaces it fits,
its texture folder and real tile size, and an average swatch color for 2D. A `SurfaceFinish`
is a material id plus a color. For **colorable** materials (paint, plaster, stucco, concrete,
carpet) the color is the surface color and the texture adds only relief; for **natural**
ones (brick, stone, wood, tile, roofing) the color is a tint and white shows the material
as it is. Unknown ids from older files render as paint.

`core/operations/paint.ts` defines `PaintTarget` (a wall face, all faces of a room or of the
outside, a floor, a ceiling, the roof) and paints or reads one. Rooms are named by
`DerivedRoom.key`, which does not change when painting creates the room's record.

The paint brush lives in `stores/paint.ts`. Hovering shows the brush on the surface as a
**preview**: `project.preview()` opens a transaction that is reverted when the pointer moves
on and kept as one undo step on click (`commitPreview`). Any other change, undo or redo drops
an open preview first, and autosave skips preview states.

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
- `roofShape.ts`: roof surfaces from a building outline.
  - Flat roofs follow the outline, and a shed roof is one sloping plane over it, so both
    fit any shape.
  - Gable and hip roofs are built per rectangle. `roofParts` splits an outline whose walls
    meet at right angles into a few rectangles that may overlap (an L becomes its two
    wings). Each gets its own roof, with the ridge along its length. Where a narrower wing
    ends inside a wider one, it is cut half its own width past the wider one's wall: from
    there the wider roof is at least as high, so the end stays hidden and the two roofs
    meet in a valley.
  - An outline with slanted walls gets one gable or hip roof over its bounding rectangle.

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
  `buildHouse.ts` builds every level from the ground up to the active one, each in a group
  raised to its elevation (levels above the active one are not built). Per level it makes
  one mesh per wall (the active level also gets a cut-down copy), one per floor and ceiling,
  procedural door and window models (`openingModels.ts`), stairs (`stairMesh.ts`), fences
  (`fenceMesh.ts`), outdoor areas and the roofs. Upper levels stand on a slab, open below so
  the ceilings under it still show, with holes where stairs come up from below. The lawn
  around the house is part of the model too. Groups of levels other than the active one
  are flagged `userData.inactive`, and picking and painting look through them.
  Wall meshes are built directly rather than with CSG: each face is split into strips at the
  opening edges, and the openings get reveals. Arched and round openings are cut along their
  profile (`openingProfile` in `core/openings/shape.ts`: bottom and top heights across the
  width), so the strips break at every profile point and the reveals follow the curve. The
  door and window models extrude the same outline (`openingOutline`), so frame, glass and
  leaf fit the hole; their own geometries are flagged `userData.ownGeometry` and disposed
  with the model. Material groups follow `WALL_SLOTS` (left
  face, right face, top and ends), so each face gets its own finish. Every mesh carries a
  `PickTag` (`userData.pick`) naming the wall, opening or room it stands for.
- `engine/ViewerEngine.ts` owns the renderer, lights, camera controls, picking and the
  selection highlight. It renders only when something changed. Walk mode (`startWalk`) keeps
  the orbit controls but puts their target a centimeter in front of the eye, so dragging
  turns the head; keys move the eye, and rays against the active level's walls keep it from
  walking through them. `setDaylight` applies the light of a time of day
  (`core/lighting/daylight.ts`: sun direction, colors and strengths, sky, ambient light, how
  dark it is): Three.js 0.160 has no scene-wide environment intensity, so dimmer environment
  maps are made from a dimmed copy of the room environment, in 5% steps, and cached.
- `engine/wallDisplay.ts` decides per wall, from the camera, which version to show in
  cutaway mode, and when the roof and ceilings are visible.
- `furniture/FurnitureLayer.ts` keeps the furniture apart from the house model, matched by
  item id, so moving a chair changes one transform instead of rebuilding the walls.
  `furniture/modelCache.ts` loads each GLB once (Draco decoder in `public/assets/draco/`)
  and hands out clones that share geometry and materials. Lamps (catalog items with a
  `light`: bulb position, power, color) get a point light and a glowing bulb. At most 16
  lamps give off real light at once and the first 4 cast shadows (so walls stop their light);
  the active level's lamps come first. Lamp models do not cast shadows, since the bulb sits
  inside the shade. By day lamps shine at 30%.
- `Viewer3D.vue` rebuilds the house on the next frame after a change to the walls,
  openings, rooms, roofs, stairs or areas of a visible level, to the settings, or to the
  active level. It syncs the furniture layer (the furniture of every visible level, each
  raised to its floor) on furniture changes, and keeps the selection in step with the 2D
  editor. Only the active level's objects can be picked, painted or furnished.

Units: the document is in centimeters; the 3D root group is scaled by 0.01 so the scene is in
meters.

## Furniture

`core/furniture/catalog.ts` reads `catalog.json`, which `tools/blender/build_furniture.py`
writes together with the models; do not edit it by hand. Each item has a size (width, depth,
height in cm) and a placement: on the floor, on a wall (with a default height) or hanging
from the ceiling.

`core/furniture/placement.ts` holds the rules, shared by 2D and 3D: an item's footprint (its
back faces plan −y at rotation 0; rotation turns clockwise on screen), snapping its back
against the nearest wall, the wall-collision test, and `planFurnitureMove` for drags.
`stores/furniture.ts` holds the item in hand and its **ghost** (UI state, not in the
document until placed) and runs drags of placed items as one transaction, so the 2D select
tool and the 3D view share one implementation. Dropping an item into a wall cancels the drag.

`core/furniture/stacking.ts` puts small things on furniture. Catalog items may have a
`surface` (the height and area of their top, which `tools/blender/furniture_surfaces.py`
measures by casting rays down over the model) or be `stackable`. A stackable item placed or
dropped over a top takes its height; the stackable items standing on an item ("riders") move,
turn and get copied with it, and drop to the floor when it is deleted. In 3D, small things
follow the point where the pointer meets the table top, not the floor under it.

**Colors and rugs.** A placed item may have a `color`. In 3D,
`viewer3d/furniture/recolor.ts` finds the model's main material (the one covering the most
surface) and swaps in a shared tinted copy, its texture turned grey and brightened so the
grain shows under the color; the plan tints the top view with an SVG filter. Rugs
(`core/furniture/rugs.ts`) have no model files: their catalog entries are presets, and a
placed rug may carry its own `size`, `pattern`, `color`, `accent` and `round`.
`footprintSize(catalogId, size)` and the placement functions take that size, so snapping,
collisions and hit tests follow a resized rug. `features/furniture/rugPicture.ts` draws the
rug on a canvas, used as the 3D texture (`rugMesh.ts`), the plan picture and the catalog
thumbnail. `CATALOG` is what the catalog lists; `FURNITURE` also holds retired items that
old projects may still use.

After a click places an item, the furniture store switches to the Select tool with the item
selected, so its inspector opens; the inspector's back button (or `B`) reopens the catalog.
`keepPlacing` (remembered in local storage) or `Shift` keeps the item in hand instead.

Door and window **styles** are opening `catalogId`s listed in `core/openings/styles.ts`, each
with a shape (`rect`, `arched`, `round`) and default sizes; the plan symbol
(`OpeningsLayer.vue`), the hole in the wall and the 3D model (`build/openingModels.ts`) follow
them. An opening may override its frame and leaf colors (`frameColor`, `leafColor`); the
material library keeps one tinted copy per color.

Source entries in `tools/assets/furniture.json` may name `keep` (the objects to keep from a
Poly Haven file that holds several plants) and `light` (copied into the catalog).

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

## Export (`features/export`)

Exports run in the browser; nothing is sent anywhere.

- **Plan pictures.** `PlanDrawing.vue` draws one level with the same layer components as the
  editor (without handles, hover or selection) into an SVG sized from `levelBounds`, with a
  footer for the title, floor area and a scale bar. `ExportHost.vue` mounts it off screen
  only while an export runs. `rasterize.ts` turns it into a standalone SVG — the editor's CSS
  does not travel with an SVG drawn into an image, so it copies the computed styles it needs
  onto each element and embeds pictures as data URLs — and draws that onto a canvas.
- **PDF.** `pdf.ts` is a small PDF writer: one JPEG picture per page (DCTDecode), A4 or A3,
  portrait or landscape by the picture's shape. It writes no vector paths, and text in it is
  limited to Latin-1, so titles are drawn in the picture instead.
- **3D picture.** `Viewer3D` registers a handle in `viewer3d/viewerRegistry.ts` while it is
  mounted. `capture()` waits until the house is rebuilt and no texture or furniture model
  is still loading (the material library and the furniture layer count their loads), then
  renders once at twice the pixel ratio without selection highlights. If only the plan is on
  screen, the export shows the 3D view for a moment and puts the layout back.

## Assets

Models and textures are static files in `public/assets/` and are loaded by URL at runtime,
so they are not bundled into the JavaScript.

Material textures come from Poly Haven (CC0, checked at https://polyhaven.com/license).
To add one:

1. Add its Poly Haven id to `tools/assets/polyhaven-textures.json` and run
   `node tools/assets/fetch-polyhaven.mjs`. This downloads `color.jpg`, `normal.jpg` (OpenGL)
   and `arm.jpg` (occlusion, roughness, metalness) and rewrites `credits.json`.
2. Shrink the maps with Blender:
   `blender -b --python-exit-code 1 -P tools/blender/optimize_textures.py -- public/assets/textures/polyhaven`
   (color maps to 1024 px, data maps to 512 px, JPEG quality 80).
3. Add a `MaterialDef` to `core/materials/catalog.ts` with the tile size from `credits.json`
   and its average color as `swatch`.

Furniture is built by one Blender script from the list in `tools/assets/furniture.json`:

1. `node tools/assets/fetch-polyhaven-models.mjs` downloads the Poly Haven models (1k glTF)
   into `tools/assets/cache/` (not committed) with their authors and license.
2. `blender -b --python-exit-code 1 -P tools/blender/build_furniture.py -- [ids]` imports
   each model (or builds it with `procedural_furniture.py`), scales it to meters, stands it
   on the floor centered, turns its front to face −y in Blender (+z in glTF, plan +y),
   reduces it to at most 20 000 triangles, shrinks its textures, exports a Draco-compressed
   GLB with WEBP textures, renders `thumb.png` (catalog) and `plan.png` (orthographic top
   view, back at the top), and rewrites `src/core/furniture/catalog.json`. Without ids it
   rebuilds everything (about 90 s). Items marked `surface` in `furniture.json` get their top
   measured, and `stackable` ones are flagged. To measure the tops again without rebuilding
   the models, run `tools/blender/measure_surfaces.py` the same way.

An item's `turn` in `furniture.json` fixes models whose front faces another way.
