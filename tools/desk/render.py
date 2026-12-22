"""Objects on the desk, seen from straight above, on a transparent ground with their shadows.
"C:/Program Files/Blender Foundation/Blender 4.5/blender.exe" -b -P tools/desk/render.py -- out_dir name
"""
import math
import sys

import bpy
from mathutils import Vector

OUT, NAME = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = "CYCLES"
S.cycles.device = "CPU"
S.render.threads_mode = "FIXED"
S.render.threads = 6
S.cycles.samples = 96
S.cycles.use_denoising = True
S.render.film_transparent = True
S.view_settings.view_transform = "Standard"
S.render.image_settings.file_format = "PNG"
S.render.image_settings.color_mode = "RGBA"


def mat(name, color, rough=0.35, metal=0.0, coat=0.0, trans=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    c = [((v / 255) / 12.92 if v / 255 <= 0.04045 else (((v / 255) + 0.055) / 1.055) ** 2.4) for v in color]
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Transmission Weight"].default_value = trans
    return m


def tube(points, material, sides=48, z=0.0, at=(0, 0, 0), smooth=True):
    """Surface of revolution along x: points are (x, radius)."""
    verts, faces = [], []
    for x, r in points:
        for i in range(sides):
            a = 2 * math.pi * (i + 0.5) / sides
            verts.append((x, r * math.cos(a), r * math.sin(a)))
    for k in range(len(points) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((k * sides + i, k * sides + j, (k + 1) * sides + j, (k + 1) * sides + i))
    faces.append(tuple(range(sides))[::-1])
    faces.append(tuple((len(points) - 1) * sides + i for i in range(sides)))
    me = bpy.data.meshes.new("tube")
    me.from_pydata(verts, [], faces)
    me.materials.append(material)
    o = bpy.data.objects.new("tube", me)
    o.location = at
    S.collection.objects.link(o)
    if smooth:
        for p in me.polygons:
            p.use_smooth = len(p.vertices) == 4
    if sides <= 8:
        for p in me.polygons:
            p.use_smooth = False
        b = o.modifiers.new("b", "BEVEL")
        b.width = 0.025
        b.segments = 3
    return o


def box(size, material, at, bevel=0.06, rot=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler[2] = rot
    o.data.materials.append(material)
    b = o.modifiers.new("b", "BEVEL")
    b.width = bevel
    b.segments = 5
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def pen(ink, body, hold):
    """A hexagonal ballpoint. With hold the pen is lifted off the paper as in a hand, its tip at the origin."""
    steel = mat("steel", (215, 218, 224), 0.22, 1.0)
    dark = mat("ink", ink, 0.3, 0, 0.6)
    shell = mat("body", body, 0.28, 0, 0.8)
    parts = [
        tube([(0.0, 0.015), (0.06, 0.045), (0.42, 0.075), (0.46, 0.13)], steel),
        tube([(0.46, 0.15), (0.72, 0.21), (1.3, 0.285), (1.42, 0.29)], dark),
        tube([(1.4, 0.31), (7.7, 0.31)], shell, sides=6, smooth=False),
        tube([(7.68, 0.27), (7.72, 0.29), (8.15, 0.285), (8.25, 0.24), (8.28, 0.1)], dark),
    ]
    root = bpy.data.objects.new("pen", None)
    S.collection.objects.link(root)
    for p in parts:
        p.parent = root
    if hold:
        root.rotation_euler = (math.radians(14), math.radians(-38), math.radians(48))
        root.location = (0, 0, 0.02)
    else:
        root.rotation_euler = (math.radians(0), 0, 0)
        root.location = (-4.1, 0, 0.29)
    return root


if NAME in ("pen-red-hold", "pen-red", "pen-blue"):
    red = NAME != "pen-blue"
    pen((150, 8, 24) if red else (16, 38, 120), (190, 12, 30) if red else (24, 54, 160), NAME.endswith("hold"))
    if NAME.endswith("hold"):
        view, center, size = 7.4, (2.75, 2.75), (900, 900)
    else:
        view, center, size = 9.4, (0, -0.25), (1200, 220)
elif NAME == "eraser":
    box((2.6, 1.35, 0.62), mat("rubber", (244, 241, 236), 0.8), (0.55, 0, 0.31), 0.13)
    box((2.2, 1.39, 0.66), mat("sleeve", (24, 78, 178), 0.55), (-0.3, 0, 0.33), 0.03)
    box((0.42, 1.395, 0.665), mat("stripe", (250, 250, 250), 0.55), (0.35, 0, 0.3325), 0.03)
    view, center, size = 4.3, (0.15, -0.15), (640, 400)
elif NAME == "sharpener":
    alloy = mat("alloy", (188, 194, 204), 0.3, 1.0)
    box((1.55, 0.95, 0.6), alloy, (0, 0, 0.3), 0.05)
    box((1.5, 0.42, 0.05), mat("blade", (232, 235, 240), 0.12, 1.0), (0.02, 0.1, 0.62), 0.01, 0.1)
    s = tube([(0, 0.11), (0.05, 0.12), (0.07, 0.05)], mat("screw", (150, 152, 158), 0.3, 1.0))
    s.rotation_euler = (0, -math.pi / 2, 0)
    s.location = (0.1, 0.1, 0.64)
    view, center, size = 2.7, (0, -0.1), (480, 360)

bpy.ops.mesh.primitive_plane_add(size=60)
ground = bpy.context.object
ground.is_shadow_catcher = True

sun = bpy.data.lights.new("key", "AREA")
sun.energy, sun.size = 1350, 5
k = bpy.data.objects.new("key", sun)
k.location = (-6, 8, 11)
k.rotation_euler = (Vector((0, 0, 0)) - k.location).to_track_quat("-Z", "Y").to_euler()
S.collection.objects.link(k)
w = bpy.data.worlds.new("w")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.42
S.world = w

cam = bpy.data.cameras.new("cam")
cam.type = "ORTHO"
cam.ortho_scale = view
c = bpy.data.objects.new("cam", cam)
c.location = (*center, 20)
S.collection.objects.link(c)
S.camera = c
S.render.resolution_x, S.render.resolution_y = size
S.render.filepath = f"{OUT}/{NAME}.png"
bpy.ops.render.render(write_still=True)
