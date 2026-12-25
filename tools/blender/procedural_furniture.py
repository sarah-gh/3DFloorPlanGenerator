"""
Furniture built from simple shapes, for what free model libraries lack: beds, wardrobes,
kitchen units, bathroom fixtures and a few more. These models are original to this project.

Conventions (Blender, Z up, meters): the item stands on z = 0, centered on x and y, with its
front facing -Y (its back, the side that goes against a wall, at +Y). The build script
exports -Y as the glTF front.

Each generator takes no arguments and adds its objects to the current scene.
"""
import math

import bmesh
import bpy

# Materials -------------------------------------------------------------------------------


def material(name, color, roughness=0.6, metallic=0.0, transmission=0.0, alpha=1.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*srgb_to_linear(color), 1)
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    if transmission:
        p.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1:
        p.inputs["Alpha"].default_value = alpha
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "BLENDED"
        if hasattr(m, "blend_method"):
            m.blend_method = "BLEND"
    return m


def srgb_to_linear(hex_color):
    h = hex_color.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def mats():
    return {
        "wood": material("Wood", "#9a7350", 0.55),
        "wood_dark": material("Dark wood", "#5a4130", 0.5),
        "white": material("White lacquer", "#f2f1ee", 0.35),
        "linen": material("Linen", "#ece8df", 0.9),
        "duvet": material("Duvet", "#8fa6b8", 0.9),
        "fabric": material("Fabric", "#b9b2a6", 0.95),
        "stone": material("Stone counter", "#d9d6d0", 0.3),
        "dark_stone": material("Dark counter", "#3d3f42", 0.35),
        "steel": material("Steel", "#c8cacc", 0.25, 1.0),
        "chrome": material("Chrome", "#e8e8e8", 0.08, 1.0),
        "black": material("Black glass", "#141518", 0.15),
        "ceramic": material("Ceramic", "#fbfbfa", 0.12),
        "glass": material("Glass", "#dfeef3", 0.02, 0.0, 1.0, 0.25),
        "screen": material("Screen", "#0b0c0e", 0.1),
        "rug": material("Rug", "#a35d4a", 1.0),
        "rug_border": material("Rug border", "#e9dcc6", 1.0),
    }


# Shapes ----------------------------------------------------------------------------------


def box(name, size, location, mat, bevel=0.008):
    """A box of `size` (x, y, z) whose bottom center is at `location`."""
    sx, sy, sz = size
    x, y, z = location
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2))
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = min(bevel, min(size) * 0.45)
        mod.segments = 2
        mod.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(mat)
    smooth(o)
    return o


def cylinder(name, radius, depth, location, mat, axis="Z", vertices=32, bevel=0.0):
    """A cylinder whose base center (for axis Z) is at `location`."""
    x, y, z = location
    rot = {"Z": (0, 0, 0), "X": (0, math.pi / 2, 0), "Y": (math.pi / 2, 0, 0)}[axis]
    offset = {"Z": (0, 0, depth / 2), "X": (0, 0, 0), "Y": (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=(x + offset[0], y + offset[1], z + offset[2]),
        rotation=rot,
    )
    o = bpy.context.active_object
    o.name = name
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(mat)
    smooth(o)
    return o


def basin(name, size, location, depth, wall, mat, bevel=0.02):
    """A box hollowed from the top (tub, sink): outer `size`, rim `wall`, cavity `depth`."""
    o = box(name, size, location, mat, bevel=0)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    top = max(bm.faces, key=lambda f: f.calc_center_median().z)
    inset = bmesh.ops.inset_region(bm, faces=[top], thickness=wall)
    bmesh.ops.translate(bm, verts=list(top.verts), vec=(0, 0, -depth))
    del inset
    bm.to_mesh(o.data)
    bm.free()
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier=mod.name)
    smooth(o)
    return o


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True
    if hasattr(o.data, "set_sharp_from_angle"):
        o.data.set_sharp_from_angle(angle=math.radians(35))


def handle(name, x, y, z, length, m, vertical=True):
    """A bar handle on a front face at y (pointing out to -y)."""
    axis = "Z" if vertical else "X"
    if vertical:
        cylinder(name, 0.006, length, (x, y - 0.02, z - length / 2), m["steel"], "Z", 12)
    else:
        cylinder(name, 0.006, length, (x, y - 0.02, z), m["steel"], axis, 12)


# Bedroom ---------------------------------------------------------------------------------


def bed(width, length=2.0, pillows=2):
    m = mats()
    frame_h, mattress_h = 0.3, 0.22
    box("Frame", (width + 0.06, length + 0.04, frame_h), (0, 0, 0), m["wood"], 0.01)
    box("Headboard", (width + 0.06, 0.06, 1.0), (0, length / 2 - 0.01, 0), m["wood"], 0.012)
    box("Mattress", (width, length - 0.04, mattress_h), (0, -0.02, frame_h), m["linen"], 0.05)
    top = frame_h + mattress_h
    box("Duvet", (width + 0.04, length * 0.68, 0.06), (0, -length * 0.16, top - 0.02), m["duvet"], 0.03)
    pw = (width - 0.12) / pillows
    for i in range(pillows):
        x = -width / 2 + 0.06 + pw * (i + 0.5)
        box(f"Pillow{i}", (pw - 0.06, 0.38, 0.12), (x, length / 2 - 0.3, top - 0.01), m["linen"], 0.05)


def bed_single():
    bed(0.9, pillows=1)


def bed_double():
    bed(1.6, pillows=2)


def wardrobe():
    m = mats()
    w, d, h = 1.0, 0.6, 2.1
    box("Body", (w, d, h), (0, 0, 0), m["white"], 0.006)
    for i, x in enumerate((-w / 4, w / 4)):
        box(f"Door{i}", (w / 2 - 0.012, 0.02, h - 0.12), (x, -d / 2 - 0.005, 0.08), m["white"], 0.004)
        handle(f"Handle{i}", x + (w / 4 - 0.06) * (1 if i == 0 else -1), -d / 2 - 0.015, 1.15, 0.3, m)


# Kitchen ---------------------------------------------------------------------------------

COUNTER = 0.9
DEPTH = 0.6


def kitchen_carcass(w, m, front="doors"):
    box("Plinth", (w - 0.02, DEPTH - 0.08, 0.1), (0, 0.02, 0), m["dark_stone"], 0)
    box("Carcass", (w, DEPTH - 0.02, COUNTER - 0.14), (0, 0.01, 0.1), m["white"], 0.004)
    if front == "doors":
        box("Front", (w - 0.006, 0.02, COUNTER - 0.18), (0, -DEPTH / 2 + 0.005, 0.11), m["white"], 0.004)
        handle("Handle", 0, -DEPTH / 2 - 0.005, COUNTER - 0.12, w * 0.6, m, vertical=False)


def counter(w, m, mat="stone"):
    box("Counter", (w, DEPTH + 0.02, 0.04), (0, 0, COUNTER - 0.04), m[mat], 0.004)


def kitchen_base():
    m = mats()
    kitchen_carcass(0.6, m)
    counter(0.6, m)


def kitchen_sink():
    m = mats()
    w = 0.8
    kitchen_carcass(w, m)
    # Counter in four pieces around the sink opening (0.5 x 0.4, centered at y = -0.02).
    sw, sd, sy = 0.5, 0.4, -0.02
    full_d = DEPTH + 0.02
    front_d = (sy - sd / 2) + full_d / 2
    back_d = full_d / 2 - (sy + sd / 2)
    z = COUNTER - 0.04
    box("Counter front", (w, front_d, 0.04), (0, -full_d / 2 + front_d / 2, z), m["stone"], 0.003)
    box("Counter back", (w, back_d, 0.04), (0, full_d / 2 - back_d / 2, z), m["stone"], 0.003)
    side = (w - sw) / 2
    for i, x in enumerate((-(sw + side) / 2, (sw + side) / 2)):
        box(f"Counter side{i}", (side, sd, 0.04), (x, sy, z), m["stone"], 0)
    basin("Sink", (sw, sd, 0.2), (0, sy, COUNTER - 0.2), 0.17, 0.015, m["steel"], 0.006)
    cylinder("Tap", 0.015, 0.25, (0, 0.2, COUNTER), m["chrome"], "Z", 16)
    cylinder("Spout", 0.012, 0.18, (0, 0.12, COUNTER + 0.24), m["chrome"], "Y", 16)


def kitchen_stove():
    m = mats()
    w = 0.6
    kitchen_carcass(w, m, front="oven")
    box("Oven door", (w - 0.02, 0.02, 0.5), (0, -DEPTH / 2 + 0.005, 0.16), m["black"], 0.004)
    handle("Oven handle", 0, -DEPTH / 2 - 0.005, 0.62, 0.45, m, vertical=False)
    box("Drawer", (w - 0.02, 0.02, 0.1), (0, -DEPTH / 2 + 0.005, 0.69), m["steel"], 0.004)
    counter(w, m, "dark_stone")
    box("Hob", (0.56, 0.5, 0.008), (0, -0.01, COUNTER), m["black"], 0.002)
    for i, (x, y) in enumerate(((-0.13, -0.12), (0.13, -0.12), (-0.13, 0.12), (0.13, 0.12))):
        cylinder(f"Burner{i}", 0.08 if i % 3 == 0 else 0.065, 0.003, (x, y - 0.01, COUNTER + 0.008), m["dark_stone"], "Z", 32)


def kitchen_wall():
    m = mats()
    w, d, h = 0.6, 0.35, 0.7
    box("Body", (w, d - 0.02, h), (0, 0.01, 0), m["white"], 0.004)
    box("Door", (w - 0.006, 0.02, h - 0.006), (0, -d / 2 + 0.005, 0.003), m["white"], 0.004)
    handle("Handle", 0, -d / 2 - 0.005, 0.06, w * 0.6, m, vertical=False)


def fridge():
    m = mats()
    w, d, h = 0.6, 0.65, 1.85
    box("Body", (w, d - 0.04, h), (0, 0.02, 0), m["white"], 0.01)
    box("Freezer door", (w, 0.04, 0.62), (0, -d / 2 + 0.02, 0.02), m["white"], 0.01)
    box("Fridge door", (w, 0.04, h - 0.68), (0, -d / 2 + 0.02, 0.66), m["white"], 0.01)
    handle("Handle1", w / 2 - 0.06, -d / 2, 0.58, 0.35, m)
    handle("Handle2", w / 2 - 0.06, -d / 2, 1.05, 0.4, m)


def washing_machine():
    m = mats()
    w, d, h = 0.6, 0.6, 0.85
    box("Body", (w, d, h), (0, 0, 0), m["white"], 0.012)
    box("Panel", (w - 0.02, 0.01, 0.1), (0, -d / 2 - 0.002, h - 0.13), m["white"], 0.003)
    cylinder("Door ring", 0.17, 0.03, (0, -d / 2 - 0.005, 0.4), m["steel"], "Y", 48)
    cylinder("Door glass", 0.13, 0.04, (0, -d / 2 - 0.01, 0.4), m["black"], "Y", 48)


# Bathroom --------------------------------------------------------------------------------


def toilet():
    m = mats()
    box("Tank", (0.38, 0.17, 0.4), (0, 0.24, 0.4), m["ceramic"], 0.03)
    cylinder("Base", 0.14, 0.36, (0, 0.05, 0), m["ceramic"], "Z", 32, 0.02)
    bowl = cylinder("Bowl", 0.19, 0.06, (0, -0.02, 0.36), m["ceramic"], "Z", 40, 0.02)
    bowl.scale = (1, 1.25, 1)
    bpy.ops.object.transform_apply(scale=True)
    seat = cylinder("Seat", 0.19, 0.02, (0, -0.02, 0.42), m["white"], "Z", 40, 0.008)
    seat.scale = (1, 1.25, 1)
    bpy.ops.object.transform_apply(scale=True)
    cylinder("Button", 0.02, 0.01, (0, 0.24, 0.8), m["chrome"], "Z", 16)


def bathtub():
    m = mats()
    basin("Tub", (1.7, 0.75, 0.56), (0, 0, 0), 0.45, 0.07, m["ceramic"], 0.025)
    cylinder("Tap", 0.018, 0.12, (0.72, 0.3, 0.56), m["chrome"], "Z", 16)
    cylinder("Spout", 0.014, 0.12, (0.72, 0.25, 0.66), m["chrome"], "Y", 16)


def shower():
    m = mats()
    s = 0.9
    basin("Tray", (s, s, 0.05), (0, 0, 0), 0.02, 0.03, m["ceramic"], 0.01)
    box("Glass front", (s, 0.008, 1.95), (0, -s / 2 + 0.004, 0.05), m["glass"], 0)
    box("Glass side", (0.008, s, 1.95), (-s / 2 + 0.004, 0, 0.05), m["glass"], 0)
    box("Frame top", (s, 0.02, 0.02), (0, -s / 2 + 0.01, 1.98), m["chrome"], 0.003)
    cylinder("Riser", 0.012, 1.2, (s / 2 - 0.12, s / 2 - 0.04, 0.9), m["chrome"], "Z", 16)
    cylinder("Head", 0.1, 0.02, (s / 2 - 0.12, s / 2 - 0.2, 2.05), m["chrome"], "Z", 32)
    cylinder("Arm", 0.01, 0.16, (s / 2 - 0.12, s / 2 - 0.12, 2.08), m["chrome"], "Y", 12)


def vanity():
    m = mats()
    w, d = 0.8, 0.5
    box("Plinth", (w - 0.04, d - 0.08, 0.08), (0, 0.02, 0), m["dark_stone"], 0)
    box("Cabinet", (w, d - 0.02, 0.72), (0, 0.01, 0.08), m["wood"], 0.006)
    box("Front", (w - 0.01, 0.02, 0.7), (0, -d / 2 + 0.005, 0.09), m["wood"], 0.004)
    handle("Handle", 0, -d / 2 - 0.005, 0.74, 0.3, m, vertical=False)
    box("Top", (w, d, 0.04), (0, 0, 0.8), m["ceramic"], 0.006)
    basin("Basin", (0.46, 0.34, 0.12), (0, -0.02, 0.84), 0.1, 0.02, m["ceramic"], 0.02)
    cylinder("Tap", 0.014, 0.16, (0, 0.17, 0.84), m["chrome"], "Z", 16)
    cylinder("Spout", 0.011, 0.1, (0, 0.13, 0.99), m["chrome"], "Y", 16)


# Living ----------------------------------------------------------------------------------


def tv_stand():
    m = mats()
    w = 1.6
    box("Stand", (w, 0.4, 0.45), (0, 0, 0.05), m["wood_dark"], 0.006)
    for x in (-w / 2 + 0.06, w / 2 - 0.06):
        box("Foot", (0.04, 0.34, 0.05), (x, 0, 0), m["black"], 0)
    box("TV base", (0.3, 0.2, 0.015), (0, 0.04, 0.5), m["black"], 0.004)
    box("TV neck", (0.06, 0.03, 0.08), (0, 0.06, 0.515), m["black"], 0)
    box("TV", (1.23, 0.04, 0.72), (0, 0.06, 0.58), m["black"], 0.006)
    box("Screen", (1.2, 0.005, 0.69), (0, 0.04 - 0.0, 0.595), m["screen"], 0)


def rug():
    m = mats()
    box("Border", (2.0, 1.4, 0.008), (0, 0, 0), m["rug_border"], 0.004)
    box("Field", (1.84, 1.24, 0.01), (0, 0, 0), m["rug"], 0.004)


# Lighting --------------------------------------------------------------------------------


def lamp_shade(name, r_bottom, r_top, height, z, mat):
    """An open drum or cone shade, its bottom rim at height z."""
    bpy.ops.mesh.primitive_cone_add(
        vertices=40, radius1=r_bottom, radius2=r_top, depth=height, end_fill_type="NOTHING",
        location=(0, 0, z + height / 2),
    )
    o = bpy.context.active_object
    o.name = name
    mod = o.modifiers.new("solid", "SOLIDIFY")
    mod.thickness = 0.004
    bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(mat)
    smooth(o)
    return o


def floor_lamp():
    m = mats()
    shade = material("Lamp shade", "#efe6d2", 0.9)
    cylinder("Base", 0.15, 0.025, (0, 0, 0), m["black"], bevel=0.008)
    cylinder("Pole", 0.012, 1.38, (0, 0, 0.025), m["steel"], vertices=16)
    lamp_shade("Shade", 0.22, 0.17, 0.3, 1.32, shade)
    cylinder("Socket", 0.025, 0.06, (0, 0, 1.38), m["steel"], vertices=16)


def table_lamp():
    m = mats()
    shade = material("Lamp shade", "#efe6d2", 0.9)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.09, location=(0, 0, 0.1))
    body = bpy.context.active_object
    body.name = "Body"
    body.scale = (1, 1, 1.15)
    bpy.ops.object.transform_apply(scale=True)
    body.data.materials.append(material("Lamp ceramic", "#5f7f86", 0.25))
    smooth(body)
    cylinder("Neck", 0.012, 0.1, (0, 0, 0.19), m["steel"], vertices=16)
    lamp_shade("Shade", 0.15, 0.11, 0.2, 0.25, shade)


# Garden ----------------------------------------------------------------------------------


def leafy(name, radius, location, mat, squash=1.0, seed=0, detail=3):
    """A lumpy ball of foliage."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=radius, location=location)
    o = bpy.context.active_object
    o.name = name
    o.scale = (1, 1, squash)
    bpy.ops.object.transform_apply(scale=True)
    tex = bpy.data.textures.new(f"{name} noise", "CLOUDS")
    tex.noise_scale = radius * 0.6
    tex.noise_depth = 2
    mod = o.modifiers.new("lumps", "DISPLACE")
    mod.texture = tex
    mod.strength = radius * 0.35
    mod.mid_level = 0.5
    mod.texture_coords = "GLOBAL"
    bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def tree_round():
    bark = material("Bark", "#5b4433", 0.9)
    leaves = material("Leaves", "#4f7a37", 0.85)
    leaves_light = material("Leaves light", "#6b9443", 0.85)
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.16, radius2=0.09, depth=2.0, location=(0, 0, 1.0))
    trunk = bpy.context.active_object
    trunk.name = "Trunk"
    trunk.data.materials.append(bark)
    smooth(trunk)
    for i, (x, y, z, r) in enumerate(
        [(0, 0, 3.0, 1.35), (0.75, 0.3, 2.55, 0.9), (-0.7, -0.35, 2.6, 0.95), (0.2, -0.7, 2.4, 0.8),
         (-0.3, 0.75, 2.45, 0.85), (0.1, 0.1, 3.75, 0.85)]
    ):
        leafy(f"Crown {i}", r, (x, y, z), leaves if i % 2 == 0 else leaves_light, 0.9)


def tree_conifer():
    bark = material("Bark", "#5b4433", 0.9)
    needles = material("Needles", "#2f5233", 0.85)
    cylinder("Trunk", 0.12, 0.9, (0, 0, 0), bark, vertices=12)
    for i, (z, r, h) in enumerate([(0.6, 1.25, 1.7), (1.5, 1.0, 1.6), (2.35, 0.75, 1.4), (3.1, 0.48, 1.25)]):
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=r, radius2=0.02, depth=h, location=(0, 0, z + h / 2))
        o = bpy.context.active_object
        o.name = f"Tier {i}"
        tex = bpy.data.textures.new(f"Tier {i} noise", "CLOUDS")
        tex.noise_scale = 0.25
        o.modifiers.new("sub", "SUBSURF").levels = 1
        bpy.ops.object.modifier_apply(modifier="sub")
        mod = o.modifiers.new("lumps", "DISPLACE")
        mod.texture = tex
        mod.strength = 0.12
        bpy.ops.object.modifier_apply(modifier=mod.name)
        o.data.materials.append(needles)
        smooth(o)


def hedge():
    leaves = material("Hedge", "#3f6b2f", 0.9)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
    o = bpy.context.active_object
    o.name = "Hedge"
    o.scale = (1.5, 0.6, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    bev = o.modifiers.new("round", "BEVEL")
    bev.width = 0.12
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)
    sub = o.modifiers.new("sub", "SUBSURF")
    sub.levels = 3
    sub.subdivision_type = "SIMPLE"
    bpy.ops.object.modifier_apply(modifier=sub.name)
    tex = bpy.data.textures.new("Hedge noise", "CLOUDS")
    tex.noise_scale = 0.12
    tex.noise_depth = 2
    mod = o.modifiers.new("leaves", "DISPLACE")
    mod.texture = tex
    mod.strength = 0.06
    mod.texture_coords = "GLOBAL"
    bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(leaves)
    for p in o.data.polygons:
        p.use_smooth = True


def flower_bush(color):
    """A round leafy bush dotted with flowers."""
    import random

    rng = random.Random(7)
    leaves = material("Bush leaves", "#4a7a35", 0.85)
    petals = material(f"Flowers {color}", color, 0.6)
    bush = leafy("Bush", 0.32, (0, 0, 0.3), leaves, 0.85, detail=3)
    # Flowers sit on the bush's surface, on its upper part.
    spots = [v.co.copy() for v in bush.data.vertices if v.co.z > 0.22]
    rng.shuffle(spots)
    for i, co in enumerate(spots[:46]):
        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=1, radius=rng.uniform(0.025, 0.04), location=(co.x, co.y, co.z)
        )
        o = bpy.context.active_object
        o.name = f"Flower {i}"
        o.data.materials.append(petals)


def flower_bush_red():
    flower_bush("#c8323a")


def flower_bush_pink():
    flower_bush("#e58fb5")


def flower_bush_yellow():
    flower_bush("#f2c53d")


GENERATORS = {
    "bed_single": bed_single,
    "bed_double": bed_double,
    "wardrobe": wardrobe,
    "kitchen_base": kitchen_base,
    "kitchen_sink": kitchen_sink,
    "kitchen_stove": kitchen_stove,
    "kitchen_wall": kitchen_wall,
    "fridge": fridge,
    "washing_machine": washing_machine,
    "toilet": toilet,
    "bathtub": bathtub,
    "shower": shower,
    "vanity": vanity,
    "tv_stand": tv_stand,
    "rug": rug,
    "floor_lamp": floor_lamp,
    "table_lamp": table_lamp,
    "tree_round": tree_round,
    "tree_conifer": tree_conifer,
    "hedge": hedge,
    "flower_bush_red": flower_bush_red,
    "flower_bush_pink": flower_bush_pink,
    "flower_bush_yellow": flower_bush_yellow,
}
