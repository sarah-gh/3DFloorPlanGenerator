"""
Measures where things can stand on a piece of furniture: the height of its top and the area
of that top, from the model itself (rays cast straight down over its footprint).

The model must be normalized (meters, standing on z = 0, centered, front facing -Y). The
result is in the plan frame used by the app: cm, x along the width, y from back (-) to
front (+), which is -Y in Blender.
"""
import bpy
from mathutils import Vector

GRID = 32
# Tops lower than this are the base or a shelf near the floor, not a top.
MIN_HEIGHT = 0.25
# Share of the footprint that must be one flat level to count as a top.
MIN_SHARE = 0.12
TOLERANCE = 0.015
# Things are kept this far from the edge of a top (cm).
MARGIN = 2.0


def measure_surface(size):
    """Returns {height, rect: [x0, y0, x1, y1], round} in cm, or None when no top is found."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    scene = bpy.context.scene
    cell_x = size.x / GRID
    cell_y = size.y / GRID
    hits = []
    for i in range(GRID):
        for j in range(GRID):
            x = (i + 0.5) * cell_x - size.x / 2
            y = (j + 0.5) * cell_y - size.y / 2
            ok, loc, normal, *_ = scene.ray_cast(
                depsgraph, Vector((x, y, size.z + 1)), Vector((0, 0, -1))
            )
            if ok and normal.z > 0.9 and loc.z > MIN_HEIGHT:
                hits.append((x, y, loc.z))
    if not hits:
        return None
    # The most common flat level; on a tie the higher one.
    counts = {}
    for _, _, z in hits:
        key = round(z / TOLERANCE)
        counts[key] = counts.get(key, 0) + 1
    best = max(counts, key=lambda k: (counts[k] + counts.get(k - 1, 0) + counts.get(k + 1, 0), k))
    level = [h for h in hits if abs(round(h[2] / TOLERANCE) - best) <= 1]
    if len(level) < MIN_SHARE * GRID * GRID:
        return None
    height = sorted(h[2] for h in level)[len(level) // 2]
    x0 = min(h[0] for h in level) - cell_x / 2
    x1 = max(h[0] for h in level) + cell_x / 2
    y0 = min(h[1] for h in level) - cell_y / 2
    y1 = max(h[1] for h in level) + cell_y / 2
    # A top that fills much less than its bounding box is round (or oval).
    cells = (x1 - x0) * (y1 - y0) / (cell_x * cell_y)
    is_round = len(level) < 0.86 * cells
    m = MARGIN
    return {
        "height": round(height * 100, 1),
        # Blender -Y is plan +y.
        "rect": [
            round(x0 * 100 + m, 1),
            round(-y1 * 100 + m, 1),
            round(x1 * 100 - m, 1),
            round(-y0 * 100 - m, 1),
        ],
        "round": is_round,
    }
