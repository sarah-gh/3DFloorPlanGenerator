"""
Shrinks material textures for the web: color maps to at most 1024 px, normal and arm maps
(data, not color) to at most 512 px, all saved as JPEG at quality 80.

Usage:
  blender -b --python-exit-code 1 -P tools/blender/optimize_textures.py -- public/assets/textures/polyhaven
"""
import os
import sys

import bpy

MAX_SIZE = {"color.jpg": 1024, "normal.jpg": 512, "arm.jpg": 512}
QUALITY = 80


def optimize(path, max_size):
    image = bpy.data.images.load(path)
    # Treat every map as raw data so the pixels are saved unchanged (no color conversion).
    image.colorspace_settings.name = "Non-Color"
    w, h = image.size
    scale = min(1.0, max_size / max(w, h))
    if scale < 1.0:
        image.scale(max(1, round(w * scale)), max(1, round(h * scale)))
    image.file_format = "JPEG"
    image.save(filepath=path, quality=QUALITY)
    bpy.data.images.remove(image)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if not args:
        raise SystemExit("Give the textures folder after --")
    count = 0
    for folder, _, files in os.walk(os.path.abspath(args[0])):
        for name in files:
            if name in MAX_SIZE:
                optimize(os.path.join(folder, name), MAX_SIZE[name])
                count += 1
    print(f"Optimized {count} textures")


main()
