"""
Builds the furniture catalog from tools/assets/furniture.json.

For every item: import it (a Poly Haven glTF from tools/assets/cache/models, or a procedural
model), normalize it (meters, standing on the floor, centered, front facing -Y in Blender,
which is +Z in glTF and +y in the plan), cut its triangle count and texture size, export a
Draco-compressed GLB, and render a thumbnail and a top view for the 2D plan.

Writes:
  public/assets/furniture/<id>/model.glb, thumb.png, plan.png
  src/core/furniture/catalog.json   (ids, names, sizes in cm, placement, tops, credits)

Usage:
  blender -b --python-exit-code 1 -P tools/blender/build_furniture.py -- [ids...]
With ids, only those items are rebuilt (the catalog keeps the others).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
import procedural_furniture  # noqa: E402
from furniture_surfaces import measure_surface  # noqa: E402

SOURCES = os.path.join(ROOT, "tools", "assets", "furniture.json")
CACHE = os.path.join(ROOT, "tools", "assets", "cache", "models")
OUT = os.path.join(ROOT, "public", "assets", "furniture")
CATALOG = os.path.join(ROOT, "src", "core", "furniture", "catalog.json")

TRIANGLE_BUDGET = 20000
THUMB_SIZE = 256
PLAN_SIZE = 256


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def import_item(item):
    if "polyhaven" in item:
        folder = os.path.join(CACHE, item["polyhaven"])
        with open(os.path.join(folder, "info.json"), encoding="utf-8") as f:
            info = json.load(f)
        bpy.ops.import_scene.gltf(filepath=os.path.join(folder, info["gltf"]))
        return {
            "source": info["source"],
            "authors": info["authors"],
            "license": info["license"],
            "title": info["name"],
        }
    procedural_furniture.GENERATORS[item["procedural"]]()
    return {"source": "procedural", "authors": ["House Designer"], "license": "project"}


def bake_transforms():
    """Applies every object's world transform to its mesh and removes all non-meshes."""
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH":
            mw = o.matrix_world.copy()
            o.parent = None
            o.data.transform(mw)
            o.matrix_world = Matrix.Identity(4)
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)


def bounds():
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in meshes():
        for v in o.data.vertices:
            lo = Vector(map(min, lo, v.co))
            hi = Vector(map(max, hi, v.co))
    return lo, hi


def normalize(turn_degrees):
    if turn_degrees:
        rot = Matrix.Rotation(math.radians(turn_degrees), 4, "Z")
        for o in meshes():
            o.data.transform(rot)
    lo, hi = bounds()
    shift = Matrix.Translation(Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    for o in meshes():
        o.data.transform(shift)
        o.data.update()
    lo, hi = bounds()
    return hi - lo


def triangle_count():
    dg = bpy.context.evaluated_depsgraph_get()
    total = 0
    for o in meshes():
        m = o.evaluated_get(dg).to_mesh()
        m.calc_loop_triangles()
        total += len(m.loop_triangles)
        o.evaluated_get(dg).to_mesh_clear()
    return total


def decimate():
    before = triangle_count()
    if before <= TRIANGLE_BUDGET:
        return before, before
    ratio = TRIANGLE_BUDGET / before
    for o in meshes():
        bpy.context.view_layer.objects.active = o
        # Modifiers cannot be applied over shape keys; furniture does not animate.
        if o.data.shape_keys:
            o.shape_key_clear()
        mod = o.modifiers.new("decimate", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return before, triangle_count()


def shrink_images(size_m):
    """Large items keep 1024 px textures; small ones 512 px."""
    limit = 1024 if max(size_m) > 0.9 else 512
    for img in bpy.data.images:
        w, h = img.size
        if max(w, h) > limit:
            s = limit / max(w, h)
            img.scale(max(1, round(w * s)), max(1, round(h * s)))


def export_glb(path):
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_image_format="WEBP",
        export_image_quality=80,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )


# Rendering --------------------------------------------------------------------------------


def setup_render(size_x, size_y):
    scene = bpy.context.scene
    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    scene.render.resolution_x = size_x
    scene.render.resolution_y = size_y
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    # AgX keeps white items (fridges, tubs) from blowing out.
    scene.view_settings.view_transform = "AgX"
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.85, 0.87, 0.9, 1)
    bg.inputs["Strength"].default_value = 0.7


def add_sun(direction, energy):
    data = bpy.data.lights.new("Sun", "SUN")
    data.energy = energy
    data.angle = math.radians(8)
    o = bpy.data.objects.new("Sun", data)
    bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    return o


def add_camera(location, target, ortho_scale=None):
    data = bpy.data.cameras.new("Camera")
    o = bpy.data.objects.new("Camera", data)
    bpy.context.scene.collection.objects.link(o)
    o.location = location
    o.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    if ortho_scale:
        data.type = "ORTHO"
        data.ortho_scale = ortho_scale
    else:
        data.lens = 50
    data.clip_end = 100
    bpy.context.scene.camera = o
    return o


def remove(objects):
    for o in objects:
        bpy.data.objects.remove(o, do_unlink=True)


def render_thumb(size, path):
    """3/4 view from the front right, framing the whole item."""
    setup_render(THUMB_SIZE, THUMB_SIZE)
    center = Vector((0, 0, size.z / 2))
    radius = size.length / 2
    fov = 2 * math.atan(36 / 2 / 50)  # 50 mm lens on a 36 mm sensor
    dist = radius / math.sin(fov / 2) * 1.02
    direction = Vector((0.75, -1.3, 0.75)).normalized()
    cam = add_camera(center + direction * dist, center)
    sun = add_sun((-0.5, 0.8, -1.0), 2.6)
    fill = add_sun((0.8, 0.4, -0.3), 0.6)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    remove([cam, sun, fill])


def render_plan(size, path):
    """Straight down, orthographic, the image covering exactly the item's footprint."""
    w, d = max(size.x, 0.01), max(size.y, 0.01)
    if w >= d:
        sx, sy = PLAN_SIZE, max(8, round(PLAN_SIZE * d / w))
    else:
        sx, sy = max(8, round(PLAN_SIZE * w / d)), PLAN_SIZE
    setup_render(sx, sy)
    cam = add_camera((0, 0, size.z + 5), (0, 0, 0), ortho_scale=max(w, d))
    # Keep image up = plan back (+Y in Blender), so the item's front is at the image bottom.
    cam.rotation_euler = (0, 0, 0)
    sun = add_sun((0.2, 0.35, -1.0), 2.4)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    remove([cam, sun])


# Main --------------------------------------------------------------------------------------


def build(item):
    reset()
    credit = import_item(item)
    if item.get("keep"):
        for o in list(bpy.context.scene.objects):
            if o.type == "MESH" and o.name not in item["keep"]:
                bpy.data.objects.remove(o, do_unlink=True)
    bake_transforms()
    size = normalize(item.get("turn", 0))
    surface = measure_surface(size) if item.get("surface") else None
    before, after = decimate()
    shrink_images(size)
    folder = os.path.join(OUT, item["id"])
    os.makedirs(folder, exist_ok=True)
    export_glb(os.path.join(folder, "model.glb"))
    render_thumb(size, os.path.join(folder, "thumb.png"))
    render_plan(size, os.path.join(folder, "plan.png"))
    entry = {
        "id": item["id"],
        "name": item["name"],
        "category": item["category"],
        "placement": item.get("placement", "floor"),
        "size": [round(size.x * 100, 1), round(size.y * 100, 1), round(size.z * 100, 1)],
        "triangles": after,
        "credit": credit,
    }
    if "elevation" in item:
        entry["elevation"] = item["elevation"]
    if surface:
        entry["surface"] = surface
    if item.get("stackable"):
        entry["stackable"] = True
    if item.get("light"):
        entry["light"] = item["light"]
    print(f"BUILT {item['id']}: {entry['size']} cm, {before} -> {after} triangles")
    return entry


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    with open(SOURCES, encoding="utf-8") as f:
        items = json.load(f)["items"]
    wanted = set(args)
    existing = {}
    if os.path.exists(CATALOG) and wanted:
        with open(CATALOG, encoding="utf-8") as f:
            existing = {e["id"]: e for e in json.load(f)}
    built = {}
    order = [i["id"] for i in items]

    def write_catalog():
        catalog = [built.get(i) or existing.get(i) for i in order]
        catalog = [e for e in catalog if e]
        os.makedirs(os.path.dirname(CATALOG), exist_ok=True)
        with open(CATALOG, "w", encoding="utf-8") as f:
            json.dump(catalog, f, indent=2)
            f.write("\n")
        return len(catalog)

    for item in items:
        if wanted and item["id"] not in wanted:
            continue
        built[item["id"]] = build(item)
        # Written after each item, so a failure later on keeps what was built so far.
        if wanted:
            write_catalog()
    print(f"Catalog: {write_catalog()} items")


main()
