"""
Headless Blender 5.x asset generator for Warkop Simulator 3D (Upgraded Visual Pass).
Adds smooth shading on curved forms, richer architectural & character details,
corrugated wall ribs, brass drawer pull, parented cash bills, and Warkop signboard.

Usage:
    blender --background --python tools/blender/build_assets.py
"""

import os
import math
import bpy
import bmesh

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


def set_smooth(obj, smooth=True):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = smooth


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


def add_cyl(name, r1, r2, depth, loc, mat, verts=20, rot=(0, 0, 0), bevel=0.0, smooth=True):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        apply_bevel(obj, width=bevel, segments=1)
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_sphere(name, r, loc, mat, segs=18, rings=12, scale=(1, 1, 1), smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_torus(name, major, minor, loc, mat, maj_seg=22, min_seg=10, rot=(0, 0, 0), smooth=True):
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
    set_smooth(obj, smooth)
    return obj


def add_lathe(name, profile, loc, mat, verts=24, smooth=True):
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
    if profile[0][0] > 0.001:
        bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    set_smooth(obj, smooth)
    return obj


def count_tris(objs):
    total = 0
    for o in objs:
        if o.type == "MESH":
            for p in o.data.polygons:
                total += max(0, len(p.vertices) - 2)
    return total


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    objs = [o for o in bpy.context.scene.objects if o.type in ("MESH", "EMPTY")]
    tris = count_tris([o for o in objs if o.type == "MESH"])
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


def palette():
    return {
        "teak": make_mat("Teak", (0.20, 0.105, 0.048), roughness=0.72),
        "teak_top": make_mat("TeakTop", (0.27, 0.145, 0.068), roughness=0.52),
        "teak_dark": make_mat("TeakDark", (0.09, 0.046, 0.022), roughness=0.84),
        "tarp": make_mat("TarpBlue", (0.07, 0.19, 0.40), roughness=0.78),
        "tarp_dark": make_mat("TarpDark", (0.04, 0.11, 0.25), roughness=0.82),
        "steel": make_mat("Steel", (0.72, 0.75, 0.78), roughness=0.24, metallic=0.88),
        "steel_dark": make_mat("SteelDark", (0.20, 0.22, 0.26), roughness=0.38, metallic=0.80),
        "aluminum": make_mat("Aluminum", (0.80, 0.82, 0.84), roughness=0.22, metallic=0.92),
        "iron": make_mat("CastIron", (0.06, 0.06, 0.07), roughness=0.62, metallic=0.65),
        "brass": make_mat("Brass", (0.80, 0.56, 0.17), roughness=0.26, metallic=0.92),
        "lpg_green": make_mat("LpgGreen", (0.14, 0.42, 0.17), roughness=0.38, metallic=0.24),
        "plastic_red": make_mat("PlasticRed", (0.58, 0.11, 0.09), roughness=0.44),
        "plastic_blue": make_mat("PlasticBlue", (0.10, 0.27, 0.54), roughness=0.44),
        "plastic_dark": make_mat("PlasticDark", (0.08, 0.09, 0.11), roughness=0.50),
        "ceramic": make_mat("CeramicWhite", (0.90, 0.87, 0.80), roughness=0.18),
        "ceramic_red": make_mat("CeramicRed", (0.68, 0.12, 0.10), roughness=0.22),
        "glass": make_mat("ClearGlass", (0.86, 0.93, 0.97), roughness=0.06, alpha=0.30),
        "galon_blue": make_mat("GalonBlue", (0.18, 0.50, 0.82), roughness=0.14, alpha=0.66),
        "asphalt": make_mat("Asphalt", (0.045, 0.052, 0.075), roughness=0.72),
        "sidewalk": make_mat("Sidewalk", (0.14, 0.15, 0.17), roughness=0.86),
        "wall_zinc": make_mat("WallZinc", (0.17, 0.21, 0.25), roughness=0.52, metallic=0.45),
        "bulb": make_mat("BulbGlow", (1.0, 0.86, 0.55), roughness=0.12, emission=(1.0, 0.78, 0.36), emission_strength=5.2),
        "lamp_shade": make_mat("LampShade", (0.12, 0.28, 0.21), roughness=0.34, metallic=0.45),
        "cord": make_mat("Cord", (0.04, 0.04, 0.04), roughness=0.85),
        "sugar": make_mat("Sugar", (0.94, 0.91, 0.85), roughness=0.9),
        "sachet_gold": make_mat("SachetGold", (0.80, 0.52, 0.10), roughness=0.28, metallic=0.52),
        "sachet_red": make_mat("SachetRed", (0.64, 0.12, 0.09), roughness=0.34, metallic=0.30),
        "sachet_cream": make_mat("SachetCream", (0.88, 0.83, 0.72), roughness=0.38),
        "noodle_yellow": make_mat("NoodleYellow", (0.88, 0.62, 0.10), roughness=0.38),
        "noodle_red": make_mat("NoodleRed", (0.72, 0.13, 0.09), roughness=0.38),
        "fried": make_mat("FriedGold", (0.72, 0.38, 0.08), roughness=0.76),
        "foam_yellow": make_mat("FoamYellow", (0.86, 0.72, 0.16), roughness=0.92),
        "scrub_green": make_mat("ScrubGreen", (0.12, 0.44, 0.20), roughness=0.95),
        "rag_blue": make_mat("RagBlue", (0.18, 0.40, 0.66), roughness=0.90),
        "book_blue": make_mat("BookBlue", (0.09, 0.24, 0.48), roughness=0.70),
        "paper": make_mat("Paper", (0.90, 0.86, 0.76), roughness=0.88),
        "sign_board": make_mat("SignBoard", (0.11, 0.13, 0.16), roughness=0.76),
        "fridge": make_mat("FridgeMint", (0.48, 0.58, 0.56), roughness=0.30, metallic=0.28),
        "money_green": make_mat("MoneyGreen", (0.16, 0.50, 0.26), roughness=0.80),
        "money_blue": make_mat("MoneyBlue", (0.16, 0.34, 0.66), roughness=0.80),
        "money_red": make_mat("MoneyRed", (0.66, 0.18, 0.18), roughness=0.80),
        "skin": make_mat("Skin", (0.56, 0.34, 0.20), roughness=0.64),
        "ojol_green": make_mat("OjolGreen", (0.09, 0.46, 0.21), roughness=0.36),
        "visor": make_mat("VisorDark", (0.03, 0.04, 0.06), roughness=0.08, metallic=0.65),
        "hair_dark": make_mat("HairDark", (0.06, 0.045, 0.038), roughness=0.74),
        "hoodie_navy": make_mat("HoodieNavy", (0.11, 0.16, 0.25), roughness=0.82),
        "led_amber": make_mat("LedAmber", (1.0, 0.65, 0.12), roughness=0.18, emission=(1.0, 0.6, 0.1), emission_strength=3.6),
        "shutter": make_mat("Shutter", (0.24, 0.28, 0.34), roughness=0.58, metallic=0.45),
        "concrete_dark": make_mat("ConcreteDark", (0.14, 0.15, 0.18), roughness=0.88),
        "concrete_warm": make_mat("ConcreteWarm", (0.24, 0.21, 0.18), roughness=0.88),
        "win_warm": make_mat("WinWarm", (1.0, 0.80, 0.44), roughness=0.18, emission=(1.0, 0.72, 0.32), emission_strength=2.2),
        "win_cool": make_mat("WinCool", (0.55, 0.76, 1.0), roughness=0.18, emission=(0.45, 0.68, 0.95), emission_strength=1.4),
        "win_off": make_mat("WinOff", (0.06, 0.08, 0.12), roughness=0.25),
        "leaf_green": make_mat("LeafGreen", (0.12, 0.29, 0.14), roughness=0.84),
        "leaf_dark": make_mat("LeafDark", (0.08, 0.20, 0.10), roughness=0.88),
        "bark": make_mat("Bark", (0.16, 0.10, 0.06), roughness=0.92),
        "road_line": make_mat("RoadLine", (0.72, 0.70, 0.62), roughness=0.78),
        "awning_red": make_mat("AwningRed", (0.48, 0.13, 0.11), roughness=0.78),
        "awning_green": make_mat("AwningGreen", (0.11, 0.34, 0.20), roughness=0.78),
        "tail_red": make_mat("TailRed", (1.0, 0.18, 0.12), roughness=0.2, emission=(1.0, 0.15, 0.1), emission_strength=3.2),
    }


def build_stall_structure():
    clear_scene()
    m = palette()

    add_box("Floor_Sidewalk", (6.8, 4.4, 0.08), (0.0, 0.3, -0.04), m["sidewalk"], bevel=0.0)
    add_box("Road_Asphalt", (22.0, 8.5, 0.08), (0.0, 6.4, -0.08), m["asphalt"], bevel=0.0)
    add_box("Street_Curb", (16.0, 0.24, 0.13), (0.0, 2.25, 0.025), m["sidewalk"], bevel=0.016)

    # U-shaped wooden cart/counter with warm teak top slabs & dark skirt molding
    add_box("Front_Body", (2.82, 0.56, 0.86), (0.0, 0.88, 0.43), m["teak"], bevel=0.008)
    add_box("Front_Top", (2.96, 0.70, 0.052), (0.0, 0.88, 0.884), m["teak_top"], bevel=0.010)
    add_box("Front_Trim", (2.86, 0.60, 0.04), (0.0, 0.88, 0.84), m["teak_dark"], bevel=0.004)
    for i in range(-6, 7):
        add_box(f"Plank_{i}", (0.18, 0.026, 0.72), (i * 0.21, 1.17, 0.44), m["teak_dark"], bevel=0.004)

    add_box("Right_Body", (0.64, 1.38, 0.84), (1.30, -0.08, 0.42), m["teak"], bevel=0.008)
    add_box("Right_Top", (0.74, 1.50, 0.052), (1.30, -0.08, 0.864), m["teak_top"], bevel=0.010)
    add_box("Left_Body", (0.64, 1.38, 0.84), (-1.30, -0.08, 0.42), m["teak"], bevel=0.008)
    add_box("Left_Top", (0.74, 1.50, 0.052), (-1.30, -0.08, 0.864), m["teak_top"], bevel=0.010)

    add_box("Back_Bench", (2.96, 0.46, 0.82), (0.0, -1.04, 0.41), m["teak_dark"], bevel=0.008)
    add_box("Back_Top", (3.06, 0.54, 0.052), (0.0, -1.04, 0.844), m["teak_top"], bevel=0.010)

    # Corrugated zinc back wall with vertical ribs
    add_box("Back_Wall", (3.44, 0.06, 2.38), (0.0, -1.32, 1.19), m["wall_zinc"], bevel=0.004)
    for rx in range(-10, 11):
        add_box(f"WallRib_{rx}", (0.055, 0.024, 2.34), (rx * 0.16, -1.28, 1.18), m["wall_zinc"], bevel=0.004)
    add_box("Rear_Shelf", (2.64, 0.26, 0.042), (0.0, -1.13, 1.46), m["teak_top"], bevel=0.006)

    # Corner posts + cross braces
    posts = [(-1.55, 1.16), (1.55, 1.16), (-1.55, -1.24), (1.55, -1.24)]
    for idx, (px, py) in enumerate(posts):
        h = 2.28 if py > 0 else 2.52
        add_box(f"Post_{idx}", (0.085, 0.085, h), (px, py, h / 2), m["teak_dark"], bevel=0.006)
    add_box("Top_Beam_F", (3.24, 0.075, 0.085), (0.0, 1.16, 2.18), m["teak_dark"], bevel=0.005)
    add_box("Top_Beam_B", (3.24, 0.075, 0.085), (0.0, -1.24, 2.40), m["teak_dark"], bevel=0.005)

    # Slanted blue tarpaulin awning roof + hanging flap
    add_box("Tarp_Main", (3.85, 3.16, 0.05), (0.0, 0.08, 2.38), m["tarp"], bevel=0.01, rot=(math.radians(-7), 0, 0))
    add_box("Tarp_Flap", (3.85, 0.04, 0.28), (0.0, 1.59, 2.09), m["tarp_dark"], bevel=0.006)
    add_cyl("Sachet_Bar", 0.013, 0.013, 2.98, (0.0, 0.90, 1.88), m["steel_dark"], verts=12, rot=(0, math.pi / 2, 0))

    # Hanging Warkop signboard panel facing inside/front (textured in Three.js)
    add_box("Warkop_Sign", (1.28, 0.036, 0.30), (0.0, -1.16, 1.94), m["sign_board"], bevel=0.008)

    # Hanging tungsten bulb + cord + enamel shade
    add_cyl("Lamp_Cord", 0.009, 0.009, 0.50, (0.0, 0.52, 2.08), m["cord"], verts=10)
    add_lathe(
        "Lamp_Shade",
        [(0.022, 0.11), (0.048, 0.085), (0.145, 0.01), (0.16, 0.0), (0.135, 0.0), (0.042, 0.072)],
        (0.0, 0.52, 1.77),
        m["lamp_shade"],
        verts=24,
    )
    add_sphere("Lamp_Bulb", 0.048, (0.0, 0.52, 1.745), m["bulb"], segs=16, rings=10, scale=(1, 1, 1.18))

    # Dirty Return Tray
    add_box("Return_Tray_Base", (0.48, 0.34, 0.016), (-0.72, 0.88, 0.918), m["steel_dark"], bevel=0.004)
    add_box("Return_Tray_RimF", (0.48, 0.02, 0.036), (-0.72, 1.04, 0.93), m["steel"], bevel=0.003)
    add_box("Return_Tray_RimB", (0.48, 0.02, 0.036), (-0.72, 0.72, 0.93), m["steel"], bevel=0.003)
    add_box("Return_Tray_RimL", (0.02, 0.34, 0.036), (-0.95, 0.88, 0.93), m["steel"], bevel=0.003)
    add_box("Return_Tray_RimR", (0.02, 0.34, 0.036), (-0.49, 0.88, 0.93), m["steel"], bevel=0.003)

    # Plastic Stools with cross-bars
    for idx, (sx, mat) in enumerate([(-0.35, m["plastic_red"]), (0.45, m["plastic_blue"])]):
        add_box(f"Stool_Seat_{idx}", (0.31, 0.31, 0.042), (sx, 1.62, 0.45), mat, bevel=0.014)
        for lx in (-0.11, 0.11):
            for ly in (-0.11, 0.11):
                add_cyl(f"Stool_Leg_{idx}_{lx}_{ly}", 0.019, 0.023, 0.45, (sx + lx, 1.62 + ly, 0.225), mat, verts=10)
        add_box(f"Stool_BraceF_{idx}", (0.22, 0.018, 0.022), (sx, 1.51, 0.18), mat, bevel=0.004)
        add_box(f"Stool_BraceB_{idx}", (0.22, 0.018, 0.022), (sx, 1.73, 0.18), mat, bevel=0.004)

    # Distant night silhouettes & street lamp pole
    add_box("Far_Wall_1", (5.5, 1.2, 4.4), (-5.2, 8.8, 2.1), m["asphalt"], bevel=0.0)
    add_box("Far_Wall_2", (7.0, 1.4, 5.4), (2.4, 9.2, 2.6), m["tarp_dark"], bevel=0.0)
    add_box("Far_Wall_3", (4.8, 1.2, 3.8), (8.2, 8.6, 1.8), m["asphalt"], bevel=0.0)
    add_cyl("Street_Pole", 0.048, 0.036, 3.85, (-3.6, 4.8, 1.925), m["steel_dark"], verts=12)
    add_box("Street_Arm", (0.90, 0.06, 0.06), (-3.18, 4.8, 3.80), m["steel_dark"], bevel=0.005)
    add_box("Street_Light", (0.30, 0.15, 0.045), (-2.80, 4.8, 3.75), m["bulb"], bevel=0.005)

    export_glb("stall_structure.glb")


def build_stove():
    clear_scene()
    m = palette()
    add_box("Stove_Body", (0.44, 0.72, 0.13), (0, 0, 0.075), m["steel"], bevel=0.014)
    add_box("Stove_FrontLip", (0.04, 0.70, 0.095), (-0.215, 0, 0.075), m["steel_dark"], bevel=0.008)
    for fx in (-0.18, 0.18):
        for fy in (-0.30, 0.30):
            add_cyl(f"Foot_{fx}_{fy}", 0.022, 0.018, 0.025, (fx, fy, 0.0125), m["plastic_dark"], verts=10)
    for idx, by in enumerate((-0.18, 0.18)):
        add_torus(f"GrateRing_{idx}", 0.105, 0.009, (0, by, 0.156), m["iron"], maj_seg=24, min_seg=8)
        add_cyl(f"BurnerCap_{idx}", 0.048, 0.042, 0.018, (0, by, 0.146), m["brass"], verts=20)
        for p in range(6):
            ang = p * math.pi / 3.0
            add_box(
                f"Prong_{idx}_{p}",
                (0.062, 0.012, 0.022),
                (0.088 * math.cos(ang), by + 0.088 * math.sin(ang), 0.158),
                m["iron"],
                bevel=0.003,
                rot=(0, 0, ang),
            )
        knob = add_cyl(f"Knob_{idx}", 0.029, 0.025, 0.032, (0, 0, 0), m["plastic_dark"], verts=16, rot=(0, math.pi / 2, 0))
        bar = add_box(f"KnobBar_{idx}", (0.014, 0.010, 0.042), (-0.020, 0, 0), m["plastic_red"], bevel=0.002)
        bpy.ops.object.select_all(action="DESELECT")
        knob.select_set(True)
        bar.select_set(True)
        bpy.context.view_layer.objects.active = knob
        bpy.ops.object.join()
        knob.name = f"Knob_{idx}"
        knob.location = (-0.236, by, 0.080)
    export_glb("stove_2burner.glb")


def build_lpg():
    clear_scene()
    m = palette()
    add_torus("LPG_BaseRing", 0.095, 0.015, (0, 0, 0.015), m["lpg_green"], maj_seg=24, min_seg=8)
    add_sphere("LPG_Body", 0.135, (0, 0, 0.155), m["lpg_green"], segs=24, rings=14, scale=(1, 1, 0.94))
    add_torus("LPG_Seam", 0.136, 0.006, (0, 0, 0.155), m["lpg_green"], maj_seg=24, min_seg=8)
    add_cyl("LPG_Collar", 0.072, 0.076, 0.068, (0, 0, 0.295), m["lpg_green"], verts=20)
    add_cyl("LPG_Valve", 0.018, 0.020, 0.048, (0, 0, 0.312), m["brass"], verts=14)
    add_box("LPG_Regulator", (0.056, 0.042, 0.038), (0.025, 0, 0.342), m["plastic_red"], bevel=0.005)
    export_glb("lpg_cylinder.glb")


def build_kettle():
    clear_scene()
    m = palette()
    prof = [
        (0.088, 0.0),
        (0.096, 0.014),
        (0.100, 0.082),
        (0.086, 0.150),
        (0.059, 0.168),
        (0.054, 0.178),
    ]
    add_lathe("Kettle_Body", prof, (0, 0, 0), m["aluminum"], verts=26)
    add_torus("Kettle_Rib", 0.099, 0.004, (0, 0, 0.082), m["steel"], maj_seg=26, min_seg=6)
    add_cyl("Kettle_Lid", 0.057, 0.048, 0.018, (0, 0, 0.180), m["aluminum"], verts=22)
    add_sphere("Kettle_LidKnob", 0.016, (0, 0, 0.199), m["plastic_dark"], segs=14, rings=8)
    add_cyl("Kettle_Spout", 0.024, 0.011, 0.135, (0, 0.115, 0.112), m["aluminum"], verts=16, rot=(math.radians(-48), 0, 0))
    add_box("Kettle_HandleTop", (0.022, 0.125, 0.020), (0, -0.01, 0.246), m["plastic_dark"], bevel=0.006)
    add_box("Kettle_HandleF", (0.018, 0.018, 0.086), (0, 0.055, 0.205), m["steel_dark"], bevel=0.004)
    add_box("Kettle_HandleB", (0.018, 0.018, 0.086), (0, -0.072, 0.205), m["steel_dark"], bevel=0.004)
    export_glb("kettle.glb")


def build_pot():
    clear_scene()
    m = palette()
    prof = [
        (0.082, 0.0),
        (0.098, 0.014),
        (0.105, 0.108),
        (0.114, 0.118),
        (0.102, 0.118),
        (0.095, 0.016),
        (0.001, 0.016),
    ]
    add_lathe("Pot_Body", prof, (0, 0, 0), m["aluminum"], verts=26)
    for sx in (-1, 1):
        add_box(f"Pot_HandleBar_{sx}", (0.036, 0.078, 0.014), (sx * 0.116, 0, 0.092), m["plastic_dark"], bevel=0.005)
        add_box(f"Pot_Bracket_{sx}", (0.018, 0.058, 0.018), (sx * 0.102, 0, 0.092), m["steel_dark"], bevel=0.003)
    export_glb("pot.glb")


def build_glass():
    clear_scene()
    m = palette()
    prof = [
        (0.028, 0.0),
        (0.031, 0.016),
        (0.038, 0.106),
        (0.041, 0.114),
        (0.036, 0.114),
        (0.033, 0.022),
        (0.001, 0.022),
    ]
    # Keep 12 segments crisp for authentic fluted gelas belimbing ribs!
    add_lathe("Glass_Body", prof, (0, 0, 0), m["glass"], verts=12, smooth=False)
    export_glb("glass_belimbing.glb")


def build_bowl():
    clear_scene()
    m = palette()
    prof = [
        (0.044, 0.0),
        (0.046, 0.014),
        (0.078, 0.046),
        (0.094, 0.082),
        (0.099, 0.089),
        (0.090, 0.089),
        (0.072, 0.048),
        (0.038, 0.018),
        (0.001, 0.018),
    ]
    add_lathe("Bowl_Body", prof, (0, 0, 0), m["ceramic"], verts=26)
    add_torus("Bowl_RimStripe", 0.095, 0.004, (0, 0, 0.082), m["ceramic_red"], maj_seg=26, min_seg=8)
    export_glb("bowl_mangkok.glb")


def build_spoon():
    clear_scene()
    m = palette()
    add_box("Spoon_Handle", (0.009, 0.125, 0.003), (0, -0.02, 0.006), m["steel"], bevel=0.001)
    add_sphere("Spoon_Head", 0.016, (0, 0.052, 0.005), m["steel"], segs=12, rings=8, scale=(0.85, 1.35, 0.35))
    export_glb("spoon.glb")


def build_rag():
    clear_scene()
    m = palette()
    add_box("Rag_Main", (0.14, 0.12, 0.016), (0, 0, 0.008), m["rag_blue"], bevel=0.006)
    add_box("Rag_Fold", (0.12, 0.09, 0.014), (0.006, -0.005, 0.020), m["paper"], bevel=0.006, rot=(0, 0, 0.18))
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
    add_lathe("Trash_Body", prof, (0, 0, 0), m["plastic_dark"], verts=20)
    export_glb("trash_bucket.glb")


def build_galon():
    clear_scene()
    m = palette()
    for lx in (-0.11, 0.11):
        for ly in (-0.11, 0.11):
            add_box(f"StandLeg_{lx}_{ly}", (0.035, 0.035, 0.34), (lx, ly, 0.17), m["teak_dark"], bevel=0.003)
    add_box("StandTop", (0.28, 0.28, 0.03), (0, 0, 0.345), m["teak_top"], bevel=0.006)
    add_cyl("Disp_Base", 0.125, 0.132, 0.14, (0, 0, 0.43), m["ceramic"], verts=20)
    add_cyl("Disp_Tap", 0.014, 0.012, 0.075, (0.145, 0, 0.415), m["plastic_red"], verts=10, rot=(0, math.pi / 2, 0))
    add_cyl("Galon_Neck", 0.042, 0.048, 0.07, (0, 0, 0.52), m["galon_blue"], verts=18)
    add_cyl("Galon_Body", 0.132, 0.132, 0.34, (0, 0, 0.72), m["galon_blue"], verts=22)
    add_torus("Galon_Rib1", 0.133, 0.008, (0, 0, 0.64), m["galon_blue"], maj_seg=22, min_seg=8)
    add_torus("Galon_Rib2", 0.133, 0.008, (0, 0, 0.80), m["galon_blue"], maj_seg=22, min_seg=8)
    export_glb("galon.glb")


def build_sink_unit():
    clear_scene()
    m = palette()
    add_box("Sink_RimF", (0.44, 0.04, 0.03), (0, 0.24, 0.015), m["steel"], bevel=0.005)
    add_box("Sink_RimB", (0.44, 0.04, 0.03), (0, -0.24, 0.015), m["steel"], bevel=0.005)
    add_box("Sink_RimL", (0.04, 0.52, 0.03), (-0.20, 0, 0.015), m["steel"], bevel=0.005)
    add_box("Sink_RimR", (0.04, 0.52, 0.03), (0.20, 0, 0.015), m["steel"], bevel=0.005)
    add_box("Sink_Basin", (0.38, 0.44, 0.02), (0, 0, -0.10), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallL", (0.02, 0.46, 0.12), (-0.19, 0, -0.04), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallR", (0.02, 0.46, 0.12), (0.19, 0, -0.04), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallF", (0.38, 0.02, 0.12), (0, 0.22, -0.04), m["steel_dark"], bevel=0.002)
    add_box("Sink_WallB", (0.38, 0.02, 0.12), (0, -0.22, -0.04), m["steel_dark"], bevel=0.002)
    add_cyl("Faucet_Post", 0.016, 0.016, 0.24, (-0.18, 0, 0.13), m["aluminum"], verts=14)
    add_cyl("Faucet_Arm", 0.014, 0.012, 0.16, (-0.11, 0, 0.245), m["aluminum"], verts=14, rot=(0, math.pi / 2, 0))
    add_cyl("Faucet_Nozzle", 0.012, 0.010, 0.045, (-0.03, 0, 0.22), m["aluminum"], verts=14)
    export_glb("sink_unit.glb")


def build_sugar_jar():
    clear_scene()
    m = palette()
    add_cyl("Jar_Sugar", 0.044, 0.044, 0.082, (0, 0, 0.045), m["sugar"], verts=18)
    add_cyl("Jar_Glass", 0.052, 0.052, 0.118, (0, 0, 0.060), m["glass"], verts=18)
    add_cyl("Jar_Lid", 0.048, 0.048, 0.026, (0, 0, 0.126), m["plastic_red"], verts=18)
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
    # Shell open on -Y side (exports to Three.js +Z toward player)
    add_box("Drawer_Shell_Top", (0.38, 0.28, 0.018), (0, 0, 0.102), m["teak_dark"], bevel=0.004)
    add_box("Drawer_Shell_Bot", (0.38, 0.28, 0.018), (0, 0, 0.009), m["teak_dark"], bevel=0.004)
    add_box("Drawer_Shell_L", (0.02, 0.28, 0.10), (-0.18, 0, 0.055), m["teak_dark"], bevel=0.004)
    add_box("Drawer_Shell_R", (0.02, 0.28, 0.10), (0.18, 0, 0.055), m["teak_dark"], bevel=0.004)
    add_box("Drawer_Shell_B", (0.36, 0.02, 0.10), (0, 0.13, 0.055), m["teak_dark"], bevel=0.004)

    # Open-top hollow drawer tray + brass pull handle + bills sitting INSIDE below Drawer_Shell_Top (z=0.102)
    tray_root = bpy.data.objects.new("DrawerTray", None)
    bpy.context.collection.objects.link(tray_root)
    tray_root.location = (0, 0, 0)

    tray_parts = [
        add_box("Tray_Bot", (0.335, 0.255, 0.012), (0, -0.005, 0.024), m["teak"], bevel=0.002),
        add_box("Tray_Front", (0.335, 0.016, 0.070), (0, -0.126, 0.054), m["teak"], bevel=0.003),
        add_box("Tray_Back", (0.335, 0.014, 0.058), (0, 0.116, 0.048), m["teak"], bevel=0.002),
        add_box("Tray_L", (0.014, 0.255, 0.058), (-0.160, -0.005, 0.048), m["teak"], bevel=0.002),
        add_box("Tray_R", (0.014, 0.255, 0.058), (0.160, -0.005, 0.048), m["teak"], bevel=0.002),
        add_box("Tray_Div1", (0.010, 0.235, 0.042), (-0.052, -0.005, 0.042), m["teak_dark"], bevel=0.001),
        add_box("Tray_Div2", (0.010, 0.235, 0.042), (0.052, -0.005, 0.042), m["teak_dark"], bevel=0.001),
        add_cyl("Drawer_Pull", 0.009, 0.009, 0.075, (0, -0.142, 0.056), m["brass"], verts=12, rot=(0, math.pi / 2, 0)),
        # Bills tucked cleanly inside compartments at z = 0.036 (well below shell top at z = 0.102!)
        add_box("Bill_Green", (0.082, 0.14, 0.014), (-0.106, -0.005, 0.037), m["money_green"], bevel=0.002),
        add_box("Bill_Blue", (0.082, 0.14, 0.014), (0.0, -0.005, 0.037), m["money_blue"], bevel=0.002),
        add_box("Bill_Red", (0.082, 0.14, 0.014), (0.106, -0.005, 0.037), m["money_red"], bevel=0.002),
    ]
    for child in tray_parts:
        child.parent = tray_root
    export_glb("cash_drawer.glb")


def build_dressed_props():
    clear_scene()
    m = palette()
    ex, ey, ez = 1.02, 0.88, 0.91
    add_box("Et_FrameB", (0.44, 0.34, 0.02), (ex, ey, ez + 0.01), m["teak_dark"], bevel=0.003)
    add_box("Et_FrameT", (0.44, 0.34, 0.02), (ex, ey, ez + 0.30), m["teak_dark"], bevel=0.003)
    add_box("Et_Glass", (0.42, 0.32, 0.27), (ex, ey, ez + 0.155), m["glass"], bevel=0.002)
    for gx in (-0.11, 0.0, 0.11):
        for gy in (-0.07, 0.07):
            add_sphere(f"Fried_{gx}_{gy}", 0.042, (ex + gx, ey + gy, ez + 0.055), m["fried"], segs=12, rings=8, scale=(1.1, 0.85, 0.55))

    # Move Buku Kasbon cleanly to back shelf (zero overlap with cash drawer!)
    add_box("Kasbon_Cover", (0.17, 0.23, 0.022), (-0.78, -1.00, 0.882), m["book_blue"], bevel=0.004, rot=(0, 0, 0.24))
    add_box("Kasbon_Pages", (0.155, 0.215, 0.016), (-0.78, -1.00, 0.883), m["paper"], bevel=0.002, rot=(0, 0, 0.24))

    add_box("Fridge_Body", (0.56, 0.52, 0.92), (1.16, -1.02, 0.46), m["fridge"], bevel=0.018)
    add_box("Fridge_Handle", (0.025, 0.035, 0.24), (0.94, -0.75, 0.62), m["steel"], bevel=0.004)

    add_box("Meter_Box", (0.20, 0.08, 0.28), (-0.95, -1.24, 1.58), m["ceramic"], bevel=0.008)
    add_box("Meter_Screen", (0.12, 0.012, 0.07), (-0.95, -1.198, 1.62), m["plastic_dark"], bevel=0.002)
    add_sphere("Meter_LED", 0.009, (-0.91, -1.195, 1.54), m["led_amber"], segs=10, rings=8)

    export_glb("dressed_props.glb")


def build_character(filename, helmet=False):
    clear_scene()
    m = palette()
    jacket_mat = m["ojol_green"] if helmet else m["hoodie_navy"]

    # Smooth-shaded friendly stylized silhouette
    add_box("Torso", (0.38, 0.24, 0.48), (0, 0, 0.70), jacket_mat, bevel=0.042)
    set_smooth(bpy.context.active_object, True)
    add_torus("Collar", 0.095, 0.022, (0, 0, 0.93), jacket_mat, maj_seg=18, min_seg=8)
    for sx in (-0.10, 0.10):
        add_box(f"Thigh_{sx}", (0.13, 0.34, 0.13), (sx, -0.14, 0.48), m["plastic_dark"], bevel=0.024)
        set_smooth(bpy.context.active_object, True)
        add_box(f"Shin_{sx}", (0.12, 0.12, 0.42), (sx, -0.26, 0.24), m["plastic_dark"], bevel=0.020)
        set_smooth(bpy.context.active_object, True)
    for sx in (-0.23, 0.23):
        add_cyl(f"Arm_{sx}", 0.056, 0.048, 0.38, (sx, -0.06, 0.72), jacket_mat, verts=14, rot=(math.radians(32), 0, 0))
        add_sphere(f"Hand_{sx}", 0.046, (sx, -0.18, 0.56), m["skin"], segs=14, rings=10)
    add_cyl("Neck", 0.055, 0.055, 0.08, (0, 0, 0.96), m["skin"], verts=14)
    add_sphere("Head", 0.132, (0, 0, 1.11), m["skin"], segs=22, rings=14, scale=(0.94, 1.0, 1.08))
    add_sphere("Nose", 0.016, (0, -0.128, 1.095), m["skin"], segs=10, rings=8, scale=(0.9, 1.2, 1.1))
    for ex in (-0.048, 0.048):
        add_sphere(f"Eye_{ex}", 0.014, (ex, -0.118, 1.12), m["plastic_dark"], segs=10, rings=8)
        add_box(f"Brow_{ex}", (0.036, 0.009, 0.008), (ex, -0.122, 1.148), m["hair_dark"], bevel=0.002)

    if helmet:
        add_sphere("Ojol_Helmet", 0.154, (0, 0.01, 1.148), m["ojol_green"], segs=24, rings=14, scale=(1.02, 1.06, 0.92))
        add_box("Ojol_Visor", (0.20, 0.072, 0.074), (0, -0.105, 1.115), m["visor"], bevel=0.016)
        set_smooth(bpy.context.active_object, True)
        add_cyl("Ojol_Stripe", 0.152, 0.152, 0.036, (0, 0.01, 1.175), m["plastic_dark"], verts=20, rot=(0, math.pi / 2, 0))
    else:
        add_sphere("Hair", 0.142, (0, 0.015, 1.168), m["hair_dark"], segs=20, rings=12, scale=(1.02, 1.05, 0.72))
        for gx in (-0.050, 0.050):
            add_torus(f"GlassRim_{gx}", 0.030, 0.004, (gx, -0.125, 1.118), m["plastic_dark"], maj_seg=18, min_seg=6, rot=(math.pi / 2, 0, 0))
        add_box("GlassBridge", (0.036, 0.006, 0.006), (0, -0.126, 1.12), m["plastic_dark"], bevel=0.0)

    export_glb(filename)


def build_street_env():
    """Cozy Indonesian nighttime street environment around the warkop (Blender +Y = Three -Z)."""
    clear_scene()
    m = palette()

    # 1. White dashed road centerlines & subtle crosswalk stripes
    for rx in range(-8, 9, 2):
        add_box(f"Dash_{rx}", (0.95, 0.12, 0.014), (rx, 5.2, -0.032), m["road_line"], bevel=0.0)
    for cx in (-1.2, -0.6, 0.0, 0.6, 1.2):
        add_box(f"Zebra_{cx}", (0.34, 1.9, 0.014), (-3.8 + cx * 0.8, 3.8, -0.032), m["road_line"], bevel=0.0)

    # 2. Opposite sidewalk & curb across the road
    add_box("Opp_Sidewalk", (24.0, 2.6, 0.12), (0.0, 8.8, -0.02), m["sidewalk"], bevel=0.0)
    add_box("Opp_Curb", (24.0, 0.22, 0.14), (0.0, 7.55, 0.01), m["concrete_dark"], bevel=0.01)

    # 3. Row of Indonesian Ruko / shops across the street (varied heights, shutters, glowing windows, canopies, AC units)
    rukos = [
        (-8.0, 10.6, 3.8, 5.6, m["concrete_dark"], m["awning_red"], True),
        (-4.0, 10.4, 3.6, 6.4, m["concrete_warm"], m["awning_green"], True),
        (0.0, 10.7, 3.9, 5.2, m["concrete_dark"], m["tarp_dark"], False),
        (4.1, 10.3, 3.7, 6.8, m["concrete_warm"], m["awning_red"], True),
        (8.2, 10.6, 4.0, 5.4, m["concrete_dark"], m["awning_green"], False),
    ]
    for idx, (bx, by, bw, bh, bmat, awmat, lit_shop) in enumerate(rukos):
        add_box(f"Ruko_{idx}", (bw, 2.8, bh), (bx, by, bh / 2), bmat, bevel=0.02)
        # Parapet roof trim
        add_box(f"RukoTrim_{idx}", (bw + 0.14, 2.95, 0.22), (bx, by, bh + 0.08), m["concrete_dark"], bevel=0.01)
        # Ground floor rolling shutter
        add_box(f"Shutter_{idx}", (bw * 0.72, 0.08, 2.25), (bx, by - 1.41, 1.15), m["shutter"], bevel=0.01)
        # Shop awning canopy
        add_box(f"Awning_{idx}", (bw * 0.88, 0.95, 0.08), (bx, by - 1.82, 2.52), awmat, bevel=0.01, rot=(math.radians(-16), 0, 0))
        # Upper floor glowing windows (some warm, some cool, some dark)
        for wx in (-bw * 0.24, bw * 0.24):
            wmat = m["win_warm"] if (lit_shop and wx < 0) else m["win_cool"] if (idx % 2 == 1 and wx > 0) else m["win_off"]
            add_box(f"Win_{idx}_{wx}", (0.78, 0.08, 1.02), (bx + wx, by - 1.42, 3.85), wmat, bevel=0.01)
            add_box(f"WinFrame_{idx}_{wx}", (0.90, 0.10, 0.10), (bx + wx, by - 1.44, 3.32), m["concrete_dark"], bevel=0.005)
        # Outdoor AC box on upper facade
        add_box(f"AC_{idx}", (0.58, 0.28, 0.38), (bx + bw * 0.30, by - 1.50, 3.05), m["ceramic"], bevel=0.01)

    # 4. Flanking side walls & neighboring stall fences so left/right sides feel enclosed & lived-in
    add_box("Side_Wall_L", (0.28, 5.2, 2.25), (-4.6, 0.2, 1.12), m["concrete_warm"], bevel=0.02)
    add_box("Side_Wall_R", (0.28, 5.2, 2.25), (4.6, 0.2, 1.12), m["concrete_dark"], bevel=0.02)
    add_box("Fence_Cap_L", (0.36, 5.3, 0.10), (-4.6, 0.2, 2.28), m["concrete_dark"], bevel=0.01)
    add_box("Fence_Cap_R", (0.36, 5.3, 0.10), (4.6, 0.2, 2.28), m["concrete_dark"], bevel=0.01)
    # Small neighboring lit kiosk signboard to the right
    add_box("Neighbor_Kiosk", (2.2, 1.8, 2.4), (5.9, 1.6, 1.2), m["concrete_dark"], bevel=0.02)
    add_box("Neighbor_Win", (1.2, 0.10, 0.85), (5.9, 0.68, 1.45), m["win_warm"], bevel=0.01)

    # 5. Electric poles + overhead sagging power lines
    pole_coords = [(-4.2, 2.35), (4.2, 2.35), (2.8, 7.6)]
    for idx, (px, py) in enumerate(pole_coords):
        add_cyl(f"UtilPole_{idx}", 0.085, 0.068, 5.6, (px, py, 2.8), m["concrete_dark"], verts=10)
        add_box(f"CrossArm_{idx}", (1.1, 0.08, 0.08), (px, py, 5.15), m["steel_dark"], bevel=0.005)
    # Cable lines spanning between poles
    for cz in (4.85, 5.10):
        add_cyl(f"Cable_Front_{cz}", 0.012, 0.012, 8.6, (0.0, 2.35, cz), m["cord"], verts=6, rot=(0, math.pi / 2, 0))
    add_cyl("Cable_Cross", 0.012, 0.012, 6.0, (3.5, 4.95, 5.0), m["cord"], verts=6, rot=(math.radians(88), 0, math.radians(-15)))

    # 6. Extra warm streetlamp on right side opposite
    add_cyl("Street_Pole_R", 0.048, 0.036, 4.0, (4.8, 7.45, 2.0), m["steel_dark"], verts=10)
    add_box("Street_Arm_R", (0.92, 0.06, 0.06), (4.4, 7.45, 3.94), m["steel_dark"], bevel=0.005)
    add_box("Street_Lamp_R", (0.32, 0.16, 0.045), (4.0, 7.45, 3.88), m["bulb"], bevel=0.005)

    # 7. Parked stylized scooter / motor ojol on the left sidewalk beside the stall
    mx, my = -2.45, 1.55
    rot_m = math.radians(24)
    scooter_root = bpy.data.objects.new("ParkedScooter", None)
    bpy.context.collection.objects.link(scooter_root)
    scooter_root.location = (mx, my, 0)
    scooter_root.rotation_euler = (0, 0, rot_m)
    scooter_parts = [
        add_cyl("Wheel_F", 0.21, 0.21, 0.09, (0.50, 0, 0.21), m["plastic_dark"], verts=14, rot=(math.pi / 2, 0, 0)),
        add_cyl("Wheel_B", 0.21, 0.21, 0.09, (-0.48, 0, 0.21), m["plastic_dark"], verts=14, rot=(math.pi / 2, 0, 0)),
        add_box("Scoot_Floor", (0.54, 0.28, 0.08), (0.02, 0, 0.24), m["plastic_dark"], bevel=0.015),
        add_box("Scoot_Rear", (0.56, 0.30, 0.32), (-0.34, 0, 0.50), m["ojol_green"], bevel=0.03),
        add_box("Scoot_Seat", (0.52, 0.24, 0.10), (-0.28, 0, 0.70), m["plastic_dark"], bevel=0.025),
        add_box("Scoot_Shield", (0.18, 0.34, 0.62), (0.36, 0, 0.56), m["ojol_green"], bevel=0.028, rot=(0, math.radians(-14), 0)),
        add_cyl("Scoot_Bar", 0.022, 0.022, 0.62, (0.32, 0, 0.90), m["steel_dark"], verts=8, rot=(math.pi / 2, 0, 0)),
        add_sphere("Scoot_Headlight", 0.068, (0.44, 0, 0.74), m["bulb"], segs=10, rings=8, scale=(0.55, 1.0, 0.85)),
    ]
    for p in scooter_parts:
        p.parent = scooter_root

    # 8. Roadside trees & potted plants for organic silhouette
    tree_spots = [(-5.4, 7.9, 1.05), (5.8, 7.8, 0.95), (-3.5, 2.05, 0.58)]
    for idx, (tx, ty, ts) in enumerate(tree_spots):
        add_cyl(f"Trunk_{idx}", 0.14 * ts, 0.09 * ts, 1.8 * ts, (tx, ty, 0.9 * ts), m["bark"], verts=8)
        add_sphere(f"CanopyA_{idx}", 0.92 * ts, (tx, ty, 2.15 * ts), m["leaf_green"], segs=10, rings=7, scale=(1.1, 1.0, 0.82))
        add_sphere(f"CanopyB_{idx}", 0.68 * ts, (tx + 0.45 * ts, ty - 0.18 * ts, 2.45 * ts), m["leaf_dark"], segs=10, rings=7)
        if ts < 0.7:
            add_cyl(f"Planter_{idx}", 0.24, 0.19, 0.36, (tx, ty, 0.18), m["concrete_warm"], verts=10)

    # 9. Stacked blue plastic crate & extra gallon outside stall right edge
    add_box("Crate_1", (0.42, 0.32, 0.28), (2.15, 0.95, 0.14), m["plastic_blue"], bevel=0.01)
    add_box("Crate_2", (0.40, 0.30, 0.24), (2.16, 0.94, 0.40), m["plastic_red"], bevel=0.01, rot=(0, 0, 0.18))
    add_cyl("Extra_Galon", 0.132, 0.132, 0.36, (2.56, 1.15, 0.18), m["galon_blue"], verts=16)

    # 10. Roadside trash bin & small bollard posts along curb
    add_cyl("Road_Bin", 0.20, 0.18, 0.56, (2.85, 2.02, 0.28), m["lpg_green"], verts=12)
    add_torus("Road_Bin_Rim", 0.205, 0.02, (2.85, 2.02, 0.56), m["plastic_dark"], maj_seg=14, min_seg=6)
    for bx in (-2.0, 0.2, 2.2):
        add_cyl(f"Bollard_{bx}", 0.055, 0.055, 0.52, (bx, 2.22, 0.26), m["plastic_dark"], verts=10)
        add_cyl(f"BollardBand_{bx}", 0.058, 0.058, 0.09, (bx, 2.22, 0.42), m["road_line"], verts=10)

    export_glb("street_env.glb")


def main():
    build_stall_structure()
    build_street_env()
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
    print("ALL UPGRADED WARKOP ASSETS EXPORTED SUCCESSFULLY")


if __name__ == "__main__":
    main()
