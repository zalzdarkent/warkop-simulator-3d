"""
Headless Blender 5.x asset generator for Warkop Simulator 3D (Slice 1).
Generates stylized, beveled, low-poly .glb assets grounded at base z=0 (Blender Z-up)
exported as glTF Y-up into public/models/.

Usage:
    blender --background --python tools/blender/build_assets.py
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.65, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def apply_bevel(obj, width=0.008, segments=1):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def add_box(name, size, loc, mat, bevel=0.006, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        apply_bevel(obj, width=bevel, segments=1)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, r1, r2, depth, loc, mat, verts=16, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        apply_bevel(obj, width=bevel, segments=1)
    obj.data.materials.append(mat)
    return obj


def add_sphere(name, r, loc, mat, segs=12, rings=8, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    return obj


def add_torus(name, major, minor, loc, mat, maj_seg=18, min_seg=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=maj_seg,
        minor_segments=min_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    return obj


def add_lathe(name, profile, loc, mat, verts=16):
    """Build revolved solid from list of (radius, z) tuples."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for i in range(verts):
            ang = 2.0 * math.pi * i / verts
            v = bm.verts.new((r * math.cos(ang), r * math.sin(ang), z))
            ring.append(v)
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(verts):
            ni = (i + 1) % verts
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    # cap bottom if radius > 0
    if profile[0][0] > 0.001:
        bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def set_smooth_by_angle(obj):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def count_tris(objs):
    total = 0
    for o in objs:
        if o.type == "MESH":
            for p in o.data.polygons:
                total += max(0, len(p.vertices) - 2)
    return total


def export_glb(filename, keep_separate_names=None):
    path = os.path.join(OUT_DIR, filename)
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = count_tris(objs)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        use_selection=True,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {filename}: {tris} tris")
    return tris


# ---------------- PALETTE ----------------
def palette():
    return {
        "teak": make_mat("Teak", (0.28, 0.145, 0.068), roughness=0.72),
        "teak_top": make_mat("TeakTop", (0.37, 0.195, 0.095), roughness=0.58),
        "teak_dark": make_mat("TeakDark", (0.14, 0.072, 0.032), roughness=0.82),
        "tarp": make_mat("TarpBlue", (0.08, 0.21, 0.44), roughness=0.76),
        "tarp_dark": make_mat("TarpDark", (0.05, 0.13, 0.28), roughness=0.80),
        "steel": make_mat("Steel", (0.68, 0.71, 0.74), roughness=0.30, metallic=0.82),
        "steel_dark": make_mat("SteelDark", (0.22, 0.24, 0.27), roughness=0.42, metallic=0.75),
        "aluminum": make_mat("Aluminum", (0.76, 0.78, 0.80), roughness=0.28, metallic=0.88),
        "iron": make_mat("CastIron", (0.07, 0.07, 0.08), roughness=0.65, metallic=0.6),
        "brass": make_mat("Brass", (0.78, 0.56, 0.18), roughness=0.32, metallic=0.88),
        "lpg_green": make_mat("LpgGreen", (0.16, 0.45, 0.19), roughness=0.42, metallic=0.2),
        "plastic_red": make_mat("PlasticRed", (0.62, 0.12, 0.10), roughness=0.48),
        "plastic_blue": make_mat("PlasticBlue", (0.11, 0.30, 0.58), roughness=0.48),
        "plastic_dark": make_mat("PlasticDark", (0.10, 0.11, 0.13), roughness=0.55),
        "ceramic": make_mat("CeramicWhite", (0.88, 0.85, 0.78), roughness=0.22),
        "ceramic_red": make_mat("CeramicRed", (0.68, 0.12, 0.10), roughness=0.25),
        "glass": make_mat("ClearGlass", (0.84, 0.92, 0.95), roughness=0.08, alpha=0.32),
        "galon_blue": make_mat("GalonBlue", (0.20, 0.52, 0.82), roughness=0.18, alpha=0.68),
        "asphalt": make_mat("Asphalt", (0.06, 0.07, 0.095), roughness=0.86),
        "sidewalk": make_mat("Sidewalk", (0.16, 0.17, 0.19), roughness=0.88),
        "wall_zinc": make_mat("WallZinc", (0.20, 0.24, 0.28), roughness=0.58, metallic=0.35),
        "bulb": make_mat("BulbGlow", (1.0, 0.86, 0.55), roughness=0.15, emission=(1.0, 0.78, 0.38), emission_strength=4.5),
        "lamp_shade": make_mat("LampShade", (0.16, 0.32, 0.24), roughness=0.42, metallic=0.3),
        "cord": make_mat("Cord", (0.05, 0.05, 0.05), roughness=0.85),
        "sugar": make_mat("Sugar", (0.94, 0.91, 0.85), roughness=0.9),
        "coffee": make_mat("CoffeeBrown", (0.16, 0.08, 0.03), roughness=0.85),
        "sachet_gold": make_mat("SachetGold", (0.78, 0.52, 0.12), roughness=0.35, metallic=0.4),
        "sachet_red": make_mat("SachetRed", (0.64, 0.12, 0.09), roughness=0.38, metallic=0.25),
        "sachet_cream": make_mat("SachetCream", (0.86, 0.81, 0.70), roughness=0.42),
        "noodle_yellow": make_mat("NoodleYellow", (0.88, 0.64, 0.12), roughness=0.42),
        "noodle_red": make_mat("NoodleRed", (0.72, 0.14, 0.10), roughness=0.42),
        "fried": make_mat("FriedGold", (0.74, 0.42, 0.10), roughness=0.72),
        "foam_yellow": make_mat("FoamYellow", (0.86, 0.74, 0.18), roughness=0.92),
        "scrub_green": make_mat("ScrubGreen", (0.14, 0.46, 0.22), roughness=0.95),
        "rag_blue": make_mat("RagBlue", (0.20, 0.42, 0.68), roughness=0.90),
        "book_blue": make_mat("BookBlue", (0.10, 0.26, 0.50), roughness=0.72),
        "paper": make_mat("Paper", (0.90, 0.86, 0.76), roughness=0.88),
        "fridge": make_mat("FridgeMint", (0.52, 0.60, 0.58), roughness=0.38, metallic=0.2),
        "money_green": make_mat("MoneyGreen", (0.18, 0.52, 0.28), roughness=0.82),
        "money_blue": make_mat("MoneyBlue", (0.18, 0.36, 0.68), roughness=0.82),
        "money_red": make_mat("MoneyRed", (0.68, 0.20, 0.20), roughness=0.82),
        "skin": make_mat("Skin", (0.58, 0.36, 0.22), roughness=0.68),
        "ojol_green": make_mat("OjolGreen", (0.10, 0.46, 0.22), roughness=0.46),
        "visor": make_mat("VisorDark", (0.04, 0.05, 0.07), roughness=0.14, metallic=0.5),
        "hair_dark": make_mat("HairDark", (0.07, 0.05, 0.04), roughness=0.78),
        "hoodie_navy": make_mat("HoodieNavy", (0.12, 0.17, 0.26), roughness=0.84),
        "led_amber": make_mat("LedAmber", (1.0, 0.65, 0.12), roughness=0.2, emission=(1.0, 0.6, 0.1), emission_strength=3.0),
    }


# Blender coords: X right, Y forward (toward street? wait: export_yup maps Blender Y -> Three -Z, Blender Z -> Three +Y)
# So in Blender:
#   +X = Right (Stove side)
#   -X = Left (Galon/Sink side)
#   +Y = Toward Street / Customers (becomes -Z in Three.js, front of player camera looking down -Z!)
#   -Y = Behind Player (Back prep counter, becomes +Z in Three.js)
#   +Z = Up (becomes +Y in Three.js)


def build_stall_structure():
    clear_scene()
    m = palette()

    # Sidewalk under stall & street asphalt beyond +Y
    add_box("Floor_Sidewalk", (6.2, 4.0, 0.08), (0.0, 0.3, -0.04), m["sidewalk"], bevel=0.0)
    add_box("Road_Asphalt", (18.0, 7.5, 0.08), (0.0, 6.0, -0.08), m["asphalt"], bevel=0.0)
    add_box("Street_Curb", (14.0, 0.22, 0.12), (0.0, 2.25, 0.02), m["sidewalk"], bevel=0.015)

    # U-shaped stall base & countertops (top surface z = 0.90)
    # 1. Front counter (y = +0.85, spans x=-1.45..+1.45)
    add_box("Front_Body", (2.82, 0.56, 0.86), (0.0, 0.88, 0.43), m["teak"], bevel=0.008)
    add_box("Front_Top", (2.94, 0.68, 0.05), (0.0, 0.88, 0.885), m["teak_top"], bevel=0.008)
    # Decorative vertical planks on customer-facing side
    for i in range(-6, 7):
        add_box(f"Plank_{i}", (0.18, 0.025, 0.72), (i * 0.21, 1.17, 0.44), m["teak_dark"], bevel=0.003)

    # 2. Right wing (stove counter at x = +1.30, y = -0.35..+0.60)
    add_box("Right_Body", (0.64, 1.38, 0.84), (1.30, -0.08, 0.42), m["teak"], bevel=0.008)
    add_box("Right_Top", (0.72, 1.48, 0.05), (1.30, -0.08, 0.865), m["teak_top"], bevel=0.008)

    # 3. Left wing (sink & galon counter at x = -1.30, y = -0.35..+0.60)
    add_box("Left_Body", (0.64, 1.38, 0.84), (-1.30, -0.08, 0.42), m["teak"], bevel=0.008)
    add_box("Left_Top", (0.72, 1.48, 0.05), (-1.30, -0.08, 0.865), m["teak_top"], bevel=0.008)

    # 4. Back shelf wall / low rear bench (y = -1.12)
    add_box("Back_Bench", (2.96, 0.46, 0.82), (0.0, -1.04, 0.41), m["teak_dark"], bevel=0.008)
    add_box("Back_Top", (3.04, 0.52, 0.05), (0.0, -1.04, 0.845), m["teak_top"], bevel=0.008)

    # Back corrugated-style wall panels
    add_box("Back_Wall", (3.4, 0.08, 2.35), (0.0, -1.32, 1.18), m["wall_zinc"], bevel=0.005)
    # Upper wall shelf above front/side for sachets/packs
    add_box("Rear_Shelf", (2.6, 0.24, 0.04), (0.0, -1.14, 1.46), m["teak_top"], bevel=0.005)

    # Wooden corner posts supporting tarpaulin roof
    posts = [(-1.55, 1.16), (1.55, 1.16), (-1.55, -1.24), (1.55, -1.24)]
    for idx, (px, py) in enumerate(posts):
        h = 2.28 if py > 0 else 2.52
        add_box(f"Post_{idx}", (0.08, 0.08, h), (px, py, h / 2), m["teak_dark"], bevel=0.005)

    # Slanted Blue Tarpaulin Awning Roof
    add_box("Tarp_Main", (3.75, 3.10, 0.05), (0.0, 0.08, 2.38), m["tarp"], bevel=0.01, rot=(math.radians(-7), 0, 0))
    # Front scalloped awning flap
    add_box("Tarp_Flap", (3.75, 0.04, 0.26), (0.0, 1.56, 2.10), m["tarp_dark"], bevel=0.006)
    # Overhead crossbar for sachet strip
    add_cyl("Sachet_Bar", 0.012, 0.012, 2.95, (0.0, 0.90, 1.88), m["steel_dark"], verts=10, rot=(0, math.pi / 2, 0))

    # Hanging tungsten bulb + cord + enamel shade
    add_cyl("Lamp_Cord", 0.008, 0.008, 0.50, (0.0, 0.52, 2.08), m["cord"], verts=8)
    add_lathe(
        "Lamp_Shade",
        [(0.02, 0.10), (0.045, 0.08), (0.14, 0.01), (0.15, 0.0), (0.13, 0.0), (0.04, 0.07)],
        (0.0, 0.52, 1.77),
        m["lamp_shade"],
        verts=16,
    )
    add_sphere("Lamp_Bulb", 0.046, (0.0, 0.52, 1.75), m["bulb"], segs=12, rings=8, scale=(1, 1, 1.18))

    # Dirty Return Tray on left edge of front counter (x=-0.72, y=0.88, z=0.91)
    add_box("Return_Tray_Base", (0.48, 0.34, 0.016), (-0.72, 0.88, 0.918), m["steel_dark"], bevel=0.004)
    add_box("Return_Tray_RimF", (0.48, 0.02, 0.036), (-0.72, 1.04, 0.93), m["steel"], bevel=0.003)
    add_box("Return_Tray_RimB", (0.48, 0.02, 0.036), (-0.72, 0.72, 0.93), m["steel"], bevel=0.003)
    add_box("Return_Tray_RimL", (0.02, 0.34, 0.036), (-0.95, 0.88, 0.93), m["steel"], bevel=0.003)
    add_box("Return_Tray_RimR", (0.02, 0.34, 0.036), (-0.49, 0.88, 0.93), m["steel"], bevel=0.003)

    # Customer Plastic Stools outside front counter (x = -0.35 and +0.45, y = 1.62)
    for idx, (sx, mat) in enumerate([(-0.35, m["plastic_red"]), (0.45, m["plastic_blue"])]):
        add_box(f"Stool_Seat_{idx}", (0.30, 0.30, 0.04), (sx, 1.62, 0.45), mat, bevel=0.012)
        for lx in (-0.11, 0.11):
            for ly in (-0.11, 0.11):
                add_cyl(f"Stool_Leg_{idx}_{lx}_{ly}", 0.018, 0.022, 0.45, (sx + lx, 1.62 + ly, 0.225), mat, verts=8)

    # Distant low night silhouette buildings across the street (for atmosphere & parallax)
    add_box("Far_Wall_1", (5.0, 1.2, 4.2), (-5.2, 8.8, 2.0), m["asphalt"], bevel=0.0)
    add_box("Far_Wall_2", (6.5, 1.4, 5.2), (2.4, 9.2, 2.5), m["tarp_dark"], bevel=0.0)
    add_box("Far_Wall_3", (4.5, 1.2, 3.6), (8.0, 8.6, 1.7), m["asphalt"], bevel=0.0)
    # Street lamp pole across road
    add_cyl("Street_Pole", 0.045, 0.035, 3.8, (-3.6, 4.8, 1.9), m["steel_dark"], verts=10)
    add_box("Street_Arm", (0.85, 0.06, 0.06), (-3.2, 4.8, 3.76), m["steel_dark"], bevel=0.005)
    add_box("Street_Light", (0.28, 0.14, 0.04), (-2.85, 4.8, 3.71), m["bulb"], bevel=0.005)

    export_glb("stall_structure.glb")


def build_stove():
    clear_scene()
    m = palette()
    add_box("Stove_Body", (0.44, 0.72, 0.13), (0, 0, 0.075), m["steel"], bevel=0.012)
    # Feet
    for fx in (-0.18, 0.18):
        for fy in (-0.30, 0.30):
            add_cyl(f"Foot_{fx}_{fy}", 0.022, 0.018, 0.025, (fx, fy, 0.0125), m["plastic_dark"], verts=8)
    # Two burners along Y axis (since stove sits on right counter)
    for idx, by in enumerate((-0.18, 0.18)):
        add_torus(f"GrateRing_{idx}", 0.105, 0.009, (0, by, 0.156), m["iron"], maj_seg=18, min_seg=6)
        add_cyl(f"BurnerCap_{idx}", 0.048, 0.042, 0.018, (0, by, 0.146), m["brass"], verts=14)
        for p in range(6):
            ang = p * math.pi / 3.0
            add_box(
                f"Prong_{idx}_{p}",
                (0.06, 0.012, 0.022),
                (0.088 * math.cos(ang), by + 0.088 * math.sin(ang), 0.158),
                m["iron"],
                bevel=0.002,
                rot=(0, 0, ang),
            )
        # Rotating Knob mesh (separate named object facing -X toward player!)
        knob = add_cyl(f"Knob_{idx}", 0.028, 0.024, 0.032, (-0.232, by, 0.085), m["plastic_dark"], verts=12, rot=(0, math.pi / 2, 0))
        add_box(f"KnobBar_{idx}", (0.014, 0.010, 0.042), (-0.252, by, 0.085), m["plastic_red"], bevel=0.002)
    export_glb("stove_2burner.glb")


def build_lpg():
    clear_scene()
    m = palette()
    add_torus("LPG_BaseRing", 0.095, 0.014, (0, 0, 0.014), m["lpg_green"], maj_seg=18, min_seg=6)
    add_sphere("LPG_Body", 0.135, (0, 0, 0.155), m["lpg_green"], segs=18, rings=10, scale=(1, 1, 0.94))
    add_torus("LPG_Seam", 0.136, 0.006, (0, 0, 0.155), m["lpg_green"], maj_seg=18, min_seg=6)
    add_cyl("LPG_Collar", 0.072, 0.076, 0.065, (0, 0, 0.295), m["lpg_green"], verts=16)
    add_cyl("LPG_Valve", 0.018, 0.020, 0.048, (0, 0, 0.312), m["brass"], verts=10)
    add_box("LPG_Regulator", (0.055, 0.042, 0.038), (0.025, 0, 0.342), m["plastic_red"], bevel=0.004)
    export_glb("lpg_cylinder.glb")


def build_kettle():
    clear_scene()
    m = palette()
    prof = [
        (0.088, 0.0),
        (0.095, 0.012),
        (0.098, 0.085),
        (0.084, 0.152),
        (0.058, 0.168),
        (0.054, 0.178),
    ]
    add_lathe("Kettle_Body", prof, (0, 0, 0), m["aluminum"], verts=18)
    add_cyl("Kettle_Lid", 0.056, 0.048, 0.016, (0, 0, 0.180), m["aluminum"], verts=16)
    add_sphere("Kettle_LidKnob", 0.015, (0, 0, 0.198), m["plastic_dark"], segs=10, rings=6)
    # Spout pointing toward +Y (export forward = -Z)
    add_cyl("Kettle_Spout", 0.024, 0.011, 0.135, (0, 0.115, 0.112), m["aluminum"], verts=12, rot=(math.radians(-48), 0, 0))
    # Arched handle
    add_box("Kettle_HandleTop", (0.020, 0.12, 0.018), (0, -0.01, 0.245), m["plastic_dark"], bevel=0.004)
    add_box("Kettle_HandleF", (0.018, 0.018, 0.085), (0, 0.055, 0.205), m["steel_dark"], bevel=0.003)
    add_box("Kettle_HandleB", (0.018, 0.018, 0.085), (0, -0.072, 0.205), m["steel_dark"], bevel=0.003)
    export_glb("kettle.glb")


def build_pot():
    clear_scene()
    m = palette()
    prof = [
        (0.082, 0.0),
        (0.098, 0.012),
        (0.104, 0.108),
        (0.112, 0.118),
        (0.102, 0.118),
        (0.095, 0.016),
        (0.001, 0.016),
    ]
    add_lathe("Pot_Body", prof, (0, 0, 0), m["aluminum"], verts=18)
    for sx in (-1, 1):
        add_box(f"Pot_HandleBar_{sx}", (0.036, 0.078, 0.014), (sx * 0.116, 0, 0.092), m["plastic_dark"], bevel=0.004)
        add_box(f"Pot_Bracket_{sx}", (0.018, 0.058, 0.018), (sx * 0.102, 0, 0.092), m["steel_dark"], bevel=0.002)
    export_glb("pot.glb")


def build_glass():
    clear_scene()
    m = palette()
    prof = [
        (0.028, 0.0),
        (0.031, 0.016),
        (0.038, 0.106),
        (0.040, 0.114),
        (0.036, 0.114),
        (0.033, 0.022),
        (0.001, 0.022),
    ]
    add_lathe("Glass_Body", prof, (0, 0, 0), m["glass"], verts=12)
    export_glb("glass_belimbing.glb")


def build_bowl():
    clear_scene()
    m = palette()
    prof = [
        (0.044, 0.0),
        (0.046, 0.014),
        (0.078, 0.046),
        (0.094, 0.082),
        (0.098, 0.088),
        (0.090, 0.088),
        (0.072, 0.048),
        (0.038, 0.018),
        (0.001, 0.018),
    ]
    add_lathe("Bowl_Body", prof, (0, 0, 0), m["ceramic"], verts=18)
    add_torus("Bowl_RimStripe", 0.094, 0.004, (0, 0, 0.082), m["ceramic_red"], maj_seg=18, min_seg=6)
    export_glb("bowl_mangkok.glb")


def build_spoon():
    clear_scene()
    m = palette()
    add_box("Spoon_Handle", (0.009, 0.125, 0.003), (0, -0.02, 0.006), m["steel"], bevel=0.001)
    add_sphere("Spoon_Head", 0.016, (0, 0.052, 0.005), m["steel"], segs=10, rings=6, scale=(0.85, 1.35, 0.35))
    export_glb("spoon.glb")


def build_rag():
    clear_scene()
    m = palette()
    add_box("Rag_Main", (0.14, 0.12, 0.016), (0, 0, 0.008), m["rag_blue"], bevel=0.006)
    add_box("Rag_Fold", (0.12, 0.09, 0.014), (0.006, -0.005, 0.020), m["enamel"] if "enamel" in m else m["paper"], bevel=0.006, rot=(0, 0, 0.18))
    export_glb("rag.glb")


def build_sponge():
    clear_scene()
    m = palette()
    add_box("Sponge_Foam", (0.085, 0.058, 0.028), (0, 0, 0.014), m["foam_yellow"], bevel=0.005)
    add_box("Sponge_Scrub", (0.085, 0.058, 0.010), (0, 0, 0.032), m["scrub_green"], bevel=0.003)
    export_glb("sponge.glb")


def build_trash_bucket():
    clear_scene()
    m = palette()
    prof = [
        (0.11, 0.0),
        (0.145, 0.30),
        (0.156, 0.315),
        (0.138, 0.315),
        (0.102, 0.018),
        (0.001, 0.018),
    ]
    add_lathe("Trash_Body", prof, (0, 0, 0), m["plastic_dark"], verts=16)
    export_glb("trash_bucket.glb")


def build_galon():
    clear_scene()
    m = palette()
    # Wooden stand
    for lx in (-0.11, 0.11):
        for ly in (-0.11, 0.11):
            add_box(f"StandLeg_{lx}_{ly}", (0.035, 0.035, 0.34), (lx, ly, 0.17), m["teak_dark"], bevel=0.003)
    add_box("StandTop", (0.28, 0.28, 0.03), (0, 0, 0.345), m["teak_top"], bevel=0.005)
    # Dispenser base cup + tap facing +X (toward stall center when placed on left wing)
    add_cyl("Disp_Base", 0.125, 0.132, 0.14, (0, 0, 0.43), m["ceramic"], verts=16)
    add_cyl("Disp_Tap", 0.014, 0.012, 0.075, (0.145, 0, 0.415), m["plastic_red"], verts=8, rot=(0, math.pi / 2, 0))
    # Inverted blue 19L galon bottle
    add_cyl("Galon_Neck", 0.042, 0.048, 0.07, (0, 0, 0.52), m["galon_blue"], verts=14)
    add_cyl("Galon_Body", 0.132, 0.132, 0.34, (0, 0, 0.72), m["galon_blue"], verts=16)
    add_torus("Galon_Rib1", 0.133, 0.008, (0, 0, 0.64), m["galon_blue"], maj_seg=16, min_seg=6)
    add_torus("Galon_Rib2", 0.133, 0.008, (0, 0, 0.80), m["galon_blue"], maj_seg=16, min_seg=6)
    export_glb("galon.glb")


def build_sink_unit():
    clear_scene()
    m = palette()
    # Basin rim sitting on left counter
    add_box("Sink_RimF", (0.44, 0.04, 0.03), (0, 0.24, 0.015), m["steel"], bevel=0.004)
    add_box("Sink_RimB", (0.44, 0.04, 0.03), (0, -0.24, 0.015), m["steel"], bevel=0.004)
    add_box("Sink_RimL", (0.04, 0.52, 0.03), (-0.20, 0, 0.015), m["steel"], bevel=0.004)
    add_box("Sink_RimR", (0.04, 0.52, 0.03), (0.20, 0, 0.015), m["steel"], bevel=0.004)
    add_box("Sink_Basin", (0.38, 0.44, 0.02), (0, 0, -0.10), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallL", (0.02, 0.46, 0.12), (-0.19, 0, -0.04), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallR", (0.02, 0.46, 0.12), (0.19, 0, -0.04), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallF", (0.38, 0.02, 0.12), (0, 0.22, -0.04), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallB", (0.38, 0.02, 0.12), (0, -0.22, -0.04), m["steel_dark"], bevel=0.002)
    # Faucet
    add_cyl("Faucet_Post", 0.016, 0.016, 0.24, (-0.18, 0, 0.13), m["aluminum"], verts=10)
    add_cyl("Faucet_Arm", 0.014, 0.012, 0.16, (-0.11, 0, 0.245), m["aluminum"], verts=10, rot=(0, math.pi / 2, 0))
    add_cyl("Faucet_Nozzle", 0.012, 0.010, 0.045, (-0.03, 0, 0.22), m["aluminum"], verts=10)
    export_glb("sink_unit.glb")


def build_sugar_jar():
    clear_scene()
    m = palette()
    add_cyl("Jar_Sugar", 0.044, 0.044, 0.082, (0, 0, 0.045), m["sugar"], verts=14)
    add_cyl("Jar_Glass", 0.052, 0.052, 0.118, (0, 0, 0.060), m["glass"], verts=14)
    add_cyl("Jar_Lid", 0.048, 0.048, 0.026, (0, 0, 0.126), m["plastic_red"], verts=14)
    export_glb("sugar_jar.glb")


def build_sachet_strip():
    clear_scene()
    m = palette()
    mats = [m["sachet_gold"], m["sachet_gold"], m["sachet_red"], m["sachet_cream"]]
    for col, mat in enumerate(mats):
        x = (col - 1.5) * 0.105
        for row in range(3):
            z = -row * 0.108
            add_box(f"Sachet_{col}_{row}", (0.082, 0.012, 0.098), (x, 0, z), mat, bevel=0.002)
    export_glb("sachet_strip.glb")


def build_noodle_pack():
    clear_scene()
    m = palette()
    add_box("Noodle_Main", (0.125, 0.036, 0.145), (0, 0, 0.074), m["noodle_yellow"], bevel=0.012)
    add_box("Noodle_Band", (0.128, 0.038, 0.042), (0, 0, 0.076), m["noodle_red"], bevel=0.006)
    export_glb("noodle_pack.glb")


def build_cash_drawer():
    clear_scene()
    m = palette()
    add_box("Drawer_Shell", (0.38, 0.28, 0.11), (0, 0, 0.055), m["teak_dark"], bevel=0.006)
    # Named child tray so engine slides it out
    tray = add_box("DrawerTray", (0.34, 0.25, 0.06), (0, -0.02, 0.05), m["teak"], bevel=0.004)
    add_box("Bill_Green", (0.09, 0.14, 0.018), (-0.09, -0.02, 0.088), m["money_green"], bevel=0.002)
    add_box("Bill_Blue", (0.09, 0.14, 0.018), (0.0, -0.02, 0.088), m["money_blue"], bevel=0.002)
    add_box("Bill_Red", (0.09, 0.14, 0.018), (0.09, -0.02, 0.088), m["money_red"], bevel=0.002)
    export_glb("cash_drawer.glb")


def build_dressed_props():
    clear_scene()
    m = palette()
    # 1. Static Etalase Gorengan (placed at front right-ish edge x=+1.02, y=+0.88, z=0.91)
    ex, ey, ez = 1.02, 0.88, 0.91
    add_box("Et_FrameB", (0.44, 0.34, 0.02), (ex, ey, ez + 0.01), m["teak_dark"], bevel=0.003)
    add_box("Et_FrameT", (0.44, 0.34, 0.02), (ex, ey, ez + 0.30), m["teak_dark"], bevel=0.003)
    add_box("Et_Glass", (0.42, 0.32, 0.27), (ex, ey, ez + 0.155), m["glass"], bevel=0.002)
    for gx in (-0.11, 0.0, 0.11):
        for gy in (-0.07, 0.07):
            add_sphere(f"Fried_{gx}_{gy}", 0.042, (ex + gx, ey + gy, ez + 0.055), m["fried"], segs=8, rings=6, scale=(1.1, 0.85, 0.55))

    # 2. Static Buku Kasbon (front counter corner x=+0.56, y=+0.74, z=0.91)
    add_box("Kasbon_Cover", (0.17, 0.23, 0.022), (0.56, 0.74, 0.922), m["book_blue"], bevel=0.004, rot=(0, 0, -0.22))
    add_box("Kasbon_Pages", (0.155, 0.215, 0.016), (0.56, 0.74, 0.923), m["paper"], bevel=0.002, rot=(0, 0, -0.22))

    # 3. Static Mini Kulkas (back right corner x=+1.20, y=-1.04, z=0)
    add_box("Fridge_Body", (0.56, 0.52, 0.92), (1.16, -1.02, 0.46), m["fridge"], bevel=0.014)
    add_box("Fridge_Handle", (0.025, 0.035, 0.24), (0.94, -0.75, 0.62), m["steel"], bevel=0.004)

    # 4. Wall Token Listrik Box (back wall x=-0.95, y=-1.26, z=1.55)
    add_box("Meter_Box", (0.20, 0.08, 0.28), (-0.95, -1.24, 1.58), m["ceramic"], bevel=0.006)
    add_box("Meter_Screen", (0.12, 0.012, 0.07), (-0.95, -1.198, 1.62), m["plastic_dark"], bevel=0.002)
    add_sphere("Meter_LED", 0.009, (-0.91, -1.195, 1.54), m["led_amber"], segs=8, rings=6)

    export_glb("dressed_props.glb")


def build_character(filename, helmet=False):
    clear_scene()
    m = palette()
    jacket_mat = m["ojol_green"] if helmet else m["hoodie_navy"]

    # Seated torso facing -Y (toward counter/player when placed at y = +1.62!)
    add_box("Torso", (0.38, 0.24, 0.48), (0, 0, 0.70), jacket_mat, bevel=0.032)
    # Legs (seated forward toward -Y)
    for sx in (-0.10, 0.10):
        add_box(f"Thigh_{sx}", (0.13, 0.34, 0.13), (sx, -0.14, 0.48), m["plastic_dark"], bevel=0.018)
        add_box(f"Shin_{sx}", (0.12, 0.12, 0.42), (sx, -0.26, 0.24), m["plastic_dark"], bevel=0.016)
    # Arms slightly resting forward
    for sx in (-0.23, 0.23):
        add_cyl(f"Arm_{sx}", 0.056, 0.048, 0.38, (sx, -0.06, 0.72), jacket_mat, verts=10, rot=(math.radians(32), 0, 0))
        add_sphere(f"Hand_{sx}", 0.046, (sx, -0.18, 0.56), m["skin"], segs=10, rings=6)
    # Neck + Head
    add_cyl("Neck", 0.055, 0.055, 0.08, (0, 0, 0.96), m["skin"], verts=10)
    add_sphere("Head", 0.132, (0, 0, 1.11), m["skin"], segs=14, rings=10, scale=(0.94, 1.0, 1.08))
    # Eyes facing -Y
    for ex in (-0.048, 0.048):
        add_sphere(f"Eye_{ex}", 0.014, (ex, -0.118, 1.12), m["plastic_dark"], segs=8, rings=6)

    if helmet:
        add_sphere("Ojol_Helmet", 0.152, (0, 0.01, 1.145), m["ojol_green"], segs=16, rings=10, scale=(1.02, 1.06, 0.92))
        add_box("Ojol_Visor", (0.21, 0.08, 0.082), (0, -0.125, 1.115), m["visor"], bevel=0.012)
        add_box("Ojol_Stripe", (0.045, 0.26, 0.015), (0, 0.01, 1.275), m["plastic_dark"], bevel=0.004)
    else:
        add_sphere("Hair", 0.140, (0, 0.015, 1.165), m["hair_dark"], segs=14, rings=8, scale=(1.02, 1.05, 0.72))
        # Glasses rim
        for gx in (-0.050, 0.050):
            add_torus(f"GlassRim_{gx}", 0.030, 0.004, (gx, -0.124, 1.118), m["plastic_dark"], maj_seg=12, min_seg=6, rot=(math.pi / 2, 0, 0))
        add_box("GlassBridge", (0.036, 0.006, 0.006), (0, -0.126, 1.12), m["plastic_dark"], bevel=0.0)

    export_glb(filename)


def main():
    build_stall_structure()
    build_stove()
    build_lpg()
    build_kettle()
    build_pot()
    build_glass()
    build_bowl()
    build_spoon()
    build_rag()
    build_sponge()
    build_trash_bucket()
    build_galon()
    build_sink_unit()
    build_sugar_jar()
    build_sachet_strip()
    build_noodle_pack()
    build_cash_drawer()
    build_dressed_props()
    build_character("customer_dimas.glb", helmet=True)
    build_character("customer_raka.glb", helmet=False)
    print("ALL WARKOP ASSETS EXPORTED SUCCESSFULLY")


if __name__ == "__main__":
    main()

