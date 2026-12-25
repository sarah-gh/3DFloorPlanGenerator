"""
Measures the tops of the built furniture models (public/assets/furniture/<id>/model.glb) and
writes them into src/core/furniture/catalog.json, with the 'surface' and 'stackable' flags
from tools/assets/furniture.json. build_furniture.py does the same for the items it builds;
this script updates the catalog without rebuilding the models.

Usage:
  blender -b --python-exit-code 1 -P tools/blender/measure_surfaces.py
"""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
from furniture_surfaces import measure_surface  # noqa: E402

SOURCES = os.path.join(ROOT, "tools", "assets", "furniture.json")
OUT = os.path.join(ROOT, "public", "assets", "furniture")
CATALOG = os.path.join(ROOT, "src", "core", "furniture", "catalog.json")


def model_size():
    from mathutils import Vector

    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return hi - lo


def main():
    with open(SOURCES, encoding="utf-8") as f:
        sources = {i["id"]: i for i in json.load(f)["items"]}
    with open(CATALOG, encoding="utf-8") as f:
        catalog = json.load(f)
    for entry in catalog:
        src = sources.get(entry["id"], {})
        entry.pop("surface", None)
        entry.pop("stackable", None)
        if src.get("stackable"):
            entry["stackable"] = True
        if not src.get("surface"):
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, entry["id"], "model.glb"))
        surface = measure_surface(model_size())
        if surface:
            entry["surface"] = surface
        print(f"SURFACE {entry['id']}: {surface}")
    with open(CATALOG, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2)
        f.write("\n")


main()
