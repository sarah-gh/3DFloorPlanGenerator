# House Designer

Design a house in 2D and see it in 3D: walls, doors and windows, rooms, roofs, materials and
furniture. The goal is a build mode in the spirit of life-simulation games, with a precise
2D plan editor next to the 3D view.

**Try it:** https://sarah-gh.github.io/3DFloorPlanGenerator/ (built and published by
`.github/workflows/pages.yml` on every push to `main`). Projects are kept in your own browser.
It works on phones too: the tools move to the bottom, the inspector becomes a sheet that
slides up, one finger works the tool, two fingers pan and pinch to zoom, and **Done** ends
drawing in place of `Esc`.

It has a 2D plan editor, a 3D view (walls, doors and windows, floors, ceilings, roofs,
cutaway, walking inside), painting with real materials, furniture, several floors with
stairs, a garden (fences, lawns, flower beds, plants and trees), day and night with lamps,
and exports to PNG and PDF. See [docs/architecture.md](docs/architecture.md).

## Using the editor

| Key                     | Action                                                |
| ----------------------- | ----------------------------------------------------- |
| `V`                     | Select and move                                       |
| `R`                     | Room: drag a rectangle of walls                       |
| `W`                     | Wall: click corner by corner; type a length           |
| `D` / `N` / `A`         | Door / window / arch: click on a wall                 |
| `S`                     | Stairs to the floor above: click to place (`T`: turn) |
| `E`                     | Fence: click post by post                             |
| `L`                     | Outdoor area: drag a rectangle, or click its corners  |
| `M`                     | Measure                                               |
| `P`                     | Paint walls, floors and the roof                      |
| `B`                     | Furniture: pick from the catalog, click               |
| `R` (item in hand)      | Turn it a quarter (`Shift+R`: 15°)                    |
| `B` (item selected)     | Back to the furniture catalog                         |
| `,` / `.`               | Turn selected furniture (`Shift`: 15°)                |
| `Ctrl+D`                | Duplicate selected furniture                          |
| `Delete`                | Delete the selection                                  |
| `Ctrl+Z` / `Ctrl+Y`     | Undo / redo                                           |
| `Ctrl+S` / `Ctrl+O`     | Save / open a `.house.json` file                      |
| `F`, `+`, `-`           | Fit, zoom in, zoom out                                |
| `G`                     | Toggle grid snapping                                  |
| `1` / `2` / `3`         | Plan only / plan and 3D side by side / 3D             |
| `K`                     | Walk through the house at eye height (3D)             |
| `Page Up` / `Page Down` | Floor above / floor below                             |
| `Alt` (held)            | Draw without snapping                                 |
| `Space` + drag          | Pan (or middle mouse button)                          |
| `?`                     | List all keyboard shortcuts                           |

In the 3D view, drag to orbit, right-drag to pan, scroll to zoom and click to select. The
toolbar switches between **Walls up**, **Cutaway** (walls between the camera and the rooms
are cut down) and **Walls down**, and shows or hides the roof. The roof shows with Walls up
on the top floor, so showing it switches to those. The browser remembers the view.

**Paint** (`P`, or the brush in the 3D toolbar) works in both views: hover a wall face,
floor or roof to preview the finish, click to paint it, `Shift`+click to paint every wall of
the room (or the whole outside), `Alt`+click to pick up a finish. The panel on the right
holds the materials, colors and recent finishes. With nothing selected, the inspector also
offers whole-house styles.

**Furniture** (`B`, or the sofa in the 3D toolbar) opens the catalog on the right. Pick an
item and move the pointer over the plan or the 3D view: it backs onto a wall when it comes
near one, and turns red where it would run into a wall. Before clicking, turn it with `R`
(`Shift+R`: 15°) or the arrows and angle box on the catalog's "in hand" card. Click to place
it: its details open in the inspector (color, position, height), and **Back to furniture**
or `B` returns to the catalog. With **Keep placing** on (or with `Shift`+click), the item
stays in hand to place several in a row. `Alt` places it without snapping, and `Esc` puts
the item in hand back. Small things (vases, books, lamps, bowls) stand on the table, cabinet
or counter under them, at its real height (measured from each model), and a table carries
what stands on it when it is moved, turned or copied. With the Select tool, drag items to
move them (in 2D or 3D); the inspector sets exact position, rotation and height.

Every item's **color** can change: the inspector's swatches or picker color its main part (a
sofa's fabric, a table's wood), keeping the texture's grain; "Original" undoes it. **Rugs**
(Furniture › Rugs) are drawn by the app: the inspector changes their width, length, shape
(rectangle or round), pattern (plain, border, stripes, checks, kilim, medallion) and both
colors.

**Walk mode** (`K`, or the walking figure in the 3D toolbar) puts the camera inside the house
at eye height: `W` `A` `S` `D` or the arrow keys walk (`Shift` runs), dragging looks around,
double-clicking the floor walks there, and walls stop you. Selecting, moving, placing and
painting work as usual. `Esc` leaves it.

Every tool button shows its name, shortcut and what it does when the pointer rests on it.

Doors and windows come in many styles, pick one in the tool options before placing, or in
the inspector:

- doors: panel, flush, glazed, arched, with a transom (glass above), with side lights,
  French, sliding glass, barn (slides on a rail along the wall);
- windows: casement, with a top light, arched, round, floor to ceiling, grid, sliding,
  single pane;
- arches: square or round-topped.

Width, height and (for windows) sill height can be set freely; a style brings sensible
sizes when you switch to it. The inspector also sets the **frame color** and, for doors, the
**door color**.

**Day and night.** The sun button at the right of the 3D toolbar sets the time of day: drag
the slider or pick Morning, Noon, Sunset or Night. The sun moves and the sky, light and
shadows follow. **Lamps** (Furniture › Lighting: ceiling lamps, pendants, chandeliers, floor,
table, desk and wall lamps) give off light; they show best at night. Switch one in the
inspector, or all of them from the sun button.

**Floors.** The floor switcher at the bottom left of the plan moves between floors and adds
one on top: either with the same outside walls as the floor below, or empty. Each floor sits
on the walls of the one below, so changing a floor's wall height raises the floors above it.
The roof moves to the new top floor. The plan shows the floor below faintly, to draw on, and
the 3D view shows the active floor with the floors under it (floors above are hidden).
**Stairs** (`S`) climb from the floor they are on to the one above; their steps follow the
floor height, and they cut an opening in the floor above. They are straight, or L-shaped
with a landing where they turn; pick the shape in the tool options or in the inspector. `R`
turns them while placing, and `T` makes an L-shaped stair turn the other way.

**Garden.** **Fences** (`E`) are drawn like walls but do not make rooms. **Outdoor areas**
(`L`) are lawns, patios, paths, driveways, gravel, decks, flower beds (soil) and mulch beds:
pick one in the tool options, then drag a rectangle or click the corners (close it on the
first corner, with a double-click or with Enter). Paint them, stairs and fences like any
other surface. **Plants** are in Furniture › Garden (or "Plants & trees…" in the area tool's
options): flower bushes, flower patches and borders, a fern, a wild bush, a hedge, two kinds
of tree, planters and an outdoor wall lantern.

To trace an existing plan, open the inspector with nothing selected, add a **Background
picture**, press **Calibrate**, click both ends of a line whose real length you know, type
that length and press Enter.

The project is also saved in the browser automatically.

**Export** (top bar):

- _Picture of the 3D view_: a PNG of the 3D view as the camera shows it now, at twice the
  screen resolution.
- _Floor plan picture_: a PNG of the current floor's plan with rooms, sizes, doors, windows,
  furniture, a title, the floor area and a scale bar.
- _Floor plans for printing_: a PDF with one A4 page for each floor that has walls. The pages are pictures, not
  vector drawings.

**Help** (top bar) opens the getting-started guide, which also appears on the first visit,
and the list of keyboard shortcuts.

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
    furniture/  furniture catalog (generated) and placement: footprints, wall snapping
    openings/   door, window and arch styles, and their shapes (rectangular, arched, round)
    lighting/   the light of a time of day
    geometry/   vectors, segments, polygons
    plan/       derived geometry: rooms, wall outlines, snapping, hit testing
    operations/ edits to the document (walls, openings, ...)
    history/    undo/redo
    units/      metric and imperial lengths
  stores/       Pinia stores: project, editor, selection
  features/     workspace, editor2d, viewer3d, materials, furniture, inspector, project,
                export (pictures and PDF), help (welcome and shortcuts)
  ui/           shared UI components
public/assets/  3D models and textures, served as static files
tools/assets/   asset lists and download scripts (Poly Haven textures and models)
tools/blender/  Blender scripts that build furniture and shrink textures
docs/           architecture notes
```

## Asset credits

Material textures are from [Poly Haven](https://polyhaven.com) and are
[CC0](https://polyhaven.com/license). Each texture's name, authors and source page are in
[public/assets/textures/polyhaven/credits.json](public/assets/textures/polyhaven/credits.json).

Most furniture models are also from Poly Haven (CC0); the rest (beds, kitchen, bathroom,
wardrobe, TV stand, floor and table lamps, flower bushes, trees, hedge) are modeled by
`tools/blender/procedural_furniture.py`, and rugs are drawn by the app
(`features/furniture/rugPicture.ts`). Each item's
source and authors are in [src/core/furniture/catalog.json](src/core/furniture/catalog.json)
and shown in the inspector.
