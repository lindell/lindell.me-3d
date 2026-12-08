"""Procedural Blender build script for `vaporwave_palm` (Distant Horizon Landmark).

Builds a stylized low-poly vaporwave palm tree (~2.40m W x 2.40m D x 4.60m H)
with a gently curved 6-segment tapered trunk, crown hub, and 8 solid manifold
sleek notched low-poly arching fronds in deep sunset-violet matte palette.
"""
from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

REPO_ROOT = Path("/home/lindell/DevZone/lindell_me_3d")
ASSET_ID = "vaporwave_palm"
ITER_NAME = os.environ.get("REVIEW_ITER", "iter_2")
BLEND_PATH = REPO_ROOT / "assets_src" / ASSET_ID / f"{ASSET_ID}.blend"
EXPORT_PATH = REPO_ROOT / "public" / "assets" / "models" / f"{ASSET_ID}.glb"
REVIEW_DIR = REPO_ROOT / ".oneshot" / "reviews" / "assets" / ASSET_ID / ITER_NAME
SCRIPTS_DIR = Path("/home/lindell/.gemini/config/skills/oneshot-three/scripts")

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import inspect_glb  # noqa: E402
import review_studio  # noqa: E402


def make_matte_material(name: str, hex_color: str, roughness: float = 0.85) -> bpy.types.Material:
    """Create a glTF-compatible matte Principled BSDF material with backface culling."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = review_studio.srgb_hex_to_linear(hex_color)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def trunk_spine(t: float) -> Vector:
    """Return centerline position along the gently curved 4.08m palm trunk."""
    z = t * 4.08
    x = 0.18 * math.sin(t * math.pi * 0.72)
    y = 0.0
    return Vector((x, y, z))


def trunk_tangent(t: float) -> Vector:
    """Return unit upward tangent along the trunk spine."""
    eps = 0.002
    t0 = max(0.0, t - eps)
    t1 = min(1.0, t + eps)
    return (trunk_spine(t1) - trunk_spine(t0)).normalized()


def ring_frame(tangent: Vector) -> tuple[Vector, Vector]:
    """Return orthonormal (u, v) axes in the plane perpendicular to tangent."""
    ref = Vector((0.0, 1.0, 0.0))
    if abs(tangent.dot(ref)) > 0.95:
        ref = Vector((1.0, 0.0, 0.0))
    u = ref.cross(tangent).normalized()
    v = tangent.cross(u).normalized()
    return u, v


def add_closed_frustum(
    bm: bmesh.types.BMesh,
    p0: Vector,
    t0: Vector,
    r0: float,
    p1: Vector,
    t1: Vector,
    r1: float,
    sides: int = 8,
    mat_idx: int = 0,
) -> None:
    """Append a watertight closed manifold frustum aligned to spine tangents."""
    u0, v0 = ring_frame(t0)
    u1, v1 = ring_frame(t1)

    bot_verts = []
    top_verts = []
    for k in range(sides):
        ang = (2.0 * math.pi * k) / sides
        ca, sa = math.cos(ang), math.sin(ang)
        bot_verts.append(bm.verts.new(p0 + (u0 * ca + v0 * sa) * r0))
        top_verts.append(bm.verts.new(p1 + (u1 * ca + v1 * sa) * r1))

    for k in range(sides):
        kn = (k + 1) % sides
        f = bm.faces.new((bot_verts[k], bot_verts[kn], top_verts[kn], top_verts[k]))
        f.material_index = mat_idx
        f.smooth = False

    f_bot = bm.faces.new(list(reversed(bot_verts)))
    f_bot.material_index = mat_idx
    f_bot.smooth = False

    f_top = bm.faces.new(top_verts)
    f_top.material_index = mat_idx
    f_top.smooth = False


def build_trunk(collection: bpy.types.Collection, mat_trunk: bpy.types.Material) -> bpy.types.Object:
    """Build the 6-segment gently curved tapered palm trunk and crown hub."""
    bm = bmesh.new()
    n_seg = 6
    sides = 8

    for i in range(n_seg):
        t0 = 0.0 if i == 0 else (i / n_seg) - 0.014
        t1 = (i + 1) / n_seg
        p0 = trunk_spine(t0)
        p1 = trunk_spine(t1)
        # Keep base flush at Z=0 on segment 0
        tan0 = Vector((0.0, 0.0, 1.0)) if i == 0 else trunk_tangent(t0)
        tan1 = trunk_tangent(t1)

        if i == 0:
            r0 = 0.150
            r1 = 0.135
        else:
            r_mid = 0.132 - 0.060 * ((i - 1) / (n_seg - 2))
            r0 = r_mid * 0.90
            r1 = r_mid * 1.07

        add_closed_frustum(bm, p0, tan0, r0, p1, tan1, r1, sides=sides, mat_idx=0)

    # Crown hub socket where all palm fronds anchor cleanly inside
    hub_base = trunk_spine(0.985)
    hub_mid = trunk_spine(1.0) + Vector((0.0, 0.0, 0.05))
    hub_top = trunk_spine(1.0) + Vector((0.0, 0.0, 0.14))
    tan_top = trunk_tangent(1.0)
    u_h, v_h = ring_frame(tan_top)

    rings = [
        (hub_base, 0.072),
        (hub_mid, 0.108),
        (hub_top, 0.055),
    ]
    ring_verts = []
    for pos, rad in rings:
        rv = []
        for k in range(sides):
            ang = (2.0 * math.pi * k) / sides
            rv.append(bm.verts.new(pos + (u_h * math.cos(ang) + v_h * math.sin(ang)) * rad))
        ring_verts.append(rv)

    for r_i in range(len(ring_verts) - 1):
        for k in range(sides):
            kn = (k + 1) % sides
            f = bm.faces.new((
                ring_verts[r_i][k],
                ring_verts[r_i][kn],
                ring_verts[r_i + 1][kn],
                ring_verts[r_i + 1][k],
            ))
            f.material_index = 0
            f.smooth = False

    f_hub_bot = bm.faces.new(list(reversed(ring_verts[0])))
    f_hub_bot.material_index = 0
    f_hub_bot.smooth = False

    apex_v = bm.verts.new(hub_top + Vector((0.0, 0.0, 0.05)))
    for k in range(sides):
        kn = (k + 1) % sides
        f = bm.faces.new((ring_verts[-1][k], ring_verts[-1][kn], apex_v))
        f.material_index = 0
        f.smooth = False

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = False

    mesh = bpy.data.meshes.new("PalmTrunkMesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("PalmTrunk", mesh)
    obj.data.materials.append(mat_trunk)
    collection.objects.link(obj)
    return obj


def frond_spine_point(
    origin: Vector,
    azimuth_rad: float,
    s: float,
    reach: float,
    lift: float,
    droop: float,
) -> Vector:
    """Evaluate 3D point along a gracefully arching palm frond spine."""
    r = reach * (s ** 0.90)
    dz = lift * math.sin(s * math.pi * 0.68) - droop * (s ** 1.95)
    dx = math.cos(azimuth_rad) * r
    dy = math.sin(azimuth_rad) * r
    return origin + Vector((dx, dy, dz))


def add_notched_frond(
    bm: bmesh.types.BMesh,
    origin: Vector,
    azimuth_rad: float,
    reach: float,
    lift: float,
    droop: float,
    width_scale: float = 1.0,
    mat_main_idx: int = 0,
    mat_tip_idx: int = 1,
) -> None:
    """Append one closed manifold double-sided sleek notched low-poly palm frond."""
    # (s, half_width, thickness, wing_droop, sweep_along_tangent)
    # Bold inverted-V blade drape (0.078-0.118m) + thicker midrib (0.036-0.052m)
    # gives ~0.11-0.14m edge-on silhouette thickness for clean low-res pixelation,
    # with softened notch pinch (0.115-0.128m vs 0.155-0.188m teeth) for fuller blades.
    profile = [
        (0.00, 0.048, 0.052, 0.040, 0.000),  # thick root anchored inside crown hub
        (0.18, 0.160, 0.050, 0.085, 0.016),  # leaflet tooth 1
        (0.32, 0.115, 0.046, 0.078, 0.000),  # gentle notch 1
        (0.50, 0.188, 0.044, 0.118, 0.018),  # leaflet tooth 2 (deepest blade drape)
        (0.64, 0.128, 0.040, 0.100, 0.000),  # gentle notch 2
        (0.82, 0.155, 0.036, 0.085, 0.014),  # leaflet tooth 3
    ]

    side_dir = Vector((-math.sin(azimuth_rad), math.cos(azimuth_rad), 0.0))

    rings: list[tuple[bmesh.types.BMVert, bmesh.types.BMVert, bmesh.types.BMVert, bmesh.types.BMVert]] = []
    for s, hw, th, wd, sw in profile:
        p = frond_spine_point(origin, azimuth_rad, s, reach, lift, droop)
        s0 = max(0.0, s - 0.01)
        s1 = min(1.0, s + 0.01)
        p_prev = frond_spine_point(origin, azimuth_rad, s0, reach, lift, droop)
        p_next = frond_spine_point(origin, azimuth_rad, s1, reach, lift, droop)
        tang = (p_next - p_prev).normalized()
        up_n = side_dir.cross(tang).normalized()
        if up_n.z < 0.0:
            up_n = -up_n

        w = hw * width_scale
        v_top = bm.verts.new(p + up_n * (th * 0.55))
        v_left = bm.verts.new(p + side_dir * w - up_n * wd + tang * sw)
        v_bot = bm.verts.new(p - up_n * (th * 0.45))
        v_right = bm.verts.new(p - side_dir * w - up_n * wd + tang * sw)
        rings.append((v_top, v_left, v_bot, v_right))

    # Root cap inside crown hub
    f_root = bm.faces.new((rings[0][0], rings[0][3], rings[0][2], rings[0][1]))
    f_root.material_index = mat_main_idx
    f_root.smooth = False

    # Body quads
    n_rings = len(rings)
    for j in range(n_rings - 1):
        r_a = rings[j]
        r_b = rings[j + 1]
        for k in range(4):
            kn = (k + 1) % 4
            f = bm.faces.new((r_a[k], r_a[kn], r_b[kn], r_b[k]))
            f.material_index = mat_main_idx
            f.smooth = False

    # Sharp pointed frond tip with subtle #6B368F tip tint
    tip_pos = frond_spine_point(origin, azimuth_rad, 1.0, reach, lift, droop)
    v_tip = bm.verts.new(tip_pos)
    last = rings[-1]
    for k in range(4):
        kn = (k + 1) % 4
        f = bm.faces.new((last[k], last[kn], v_tip))
        f.material_index = mat_tip_idx
        f.smooth = False


def build_fronds(
    collection: bpy.types.Collection,
    mat_frond: bpy.types.Material,
    mat_tip: bpy.types.Material,
) -> bpy.types.Object:
    """Build 8 symmetrical radial arching palm fronds (4 wide outer + 4 upper crown)."""
    bm = bmesh.new()
    crown_origin = trunk_spine(1.0) + Vector((0.0, 0.0, 0.06))

    # 4 wide outer sweeping fronds
    outer_specs = [
        (15.0, 1.24, 0.44, 0.70, 1.00),
        (105.0, 1.20, 0.46, 0.66, 0.96),
        (195.0, 1.24, 0.43, 0.72, 1.00),
        (285.0, 1.22, 0.45, 0.68, 0.98),
    ]
    for deg, reach, lift, droop, w_scale in outer_specs:
        add_notched_frond(
            bm,
            origin=crown_origin,
            azimuth_rad=math.radians(deg),
            reach=reach,
            lift=lift,
            droop=droop,
            width_scale=w_scale,
            mat_main_idx=0,
            mat_tip_idx=1,
        )

    # 4 upper arching plume fronds peaking around 4.58-4.60m H
    upper_origin = crown_origin + Vector((0.0, 0.0, 0.04))
    upper_specs = [
        (60.0, 0.98, 0.65, 0.54, 0.90),
        (150.0, 1.00, 0.63, 0.56, 0.92),
        (240.0, 0.97, 0.66, 0.52, 0.90),
        (330.0, 0.99, 0.64, 0.55, 0.92),
    ]
    for deg, reach, lift, droop, w_scale in upper_specs:
        add_notched_frond(
            bm,
            origin=upper_origin,
            azimuth_rad=math.radians(deg),
            reach=reach,
            lift=lift,
            droop=droop,
            width_scale=w_scale,
            mat_main_idx=0,
            mat_tip_idx=1,
        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = False

    mesh = bpy.data.meshes.new("PalmFrondsMesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("PalmFronds", mesh)
    obj.data.materials.append(mat_frond)
    obj.data.materials.append(mat_tip)
    collection.objects.link(obj)
    return obj


def build_asset() -> dict:
    """Create the vaporwave_palm scene, save .blend, render review sheets, export .glb, and inspect."""
    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    col = bpy.data.collections.new("VaporwavePalm")
    scene.collection.children.link(col)

    mat_trunk = make_matte_material("Mat_PalmTrunk", "#3B1A54", roughness=0.85)
    mat_frond = make_matte_material("Mat_PalmFrond", "#562B78", roughness=0.85)
    mat_tip = make_matte_material("Mat_PalmFrondTip", "#6B368F", roughness=0.85)

    trunk_obj = build_trunk(col, mat_trunk)
    fronds_obj = build_fronds(col, mat_frond, mat_tip)
    asset_objs = [trunk_obj, fronds_obj]

    # Apply rotation/scale cleanly
    bpy.ops.object.select_all(action="DESELECT")
    for obj in asset_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = trunk_obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Save clean .blend before adding _ReviewStudio rig
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))

    # Render standardized Cycles CPU review turntable + hero horizon angle
    rendered = review_studio.render_asset_turntable(
        asset_objects=asset_objs,
        output_dir=str(REVIEW_DIR),
        forward_axis="-Y",
        symmetric=True,
        hero_pitch_deg=10.0,
        hero_azimuth_deg=20.0,
        resolution=512,
        samples=32,
        backdrop_hex="#FF9BC4",
        contact_sheet=True,
    )

    # Export ONLY the asset collection objects (excluding _ReviewStudio)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in asset_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = trunk_obj

    bpy.ops.export_scene.gltf(
        filepath=str(EXPORT_PATH),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_animations=False,
        export_nla_strips=False,
    )

    manifest = inspect_glb.write_export_manifest(
        str(EXPORT_PATH),
        str(REVIEW_DIR / "export_manifest.json"),
        extra={
            "asset_id": ASSET_ID,
            "forward_axis_three": "+Z",
            "warnings": [],
        },
    )

    return {
        "blend_path": str(BLEND_PATH),
        "export_path": str(EXPORT_PATH),
        "manifest_path": str(REVIEW_DIR / "export_manifest.json"),
        "render_files": rendered,
        "total_triangles": manifest.get("total_triangles"),
        "glb_bytes": manifest.get("glb_bytes"),
        "bounds_yup": manifest.get("bounds_yup"),
        "mesh_quality": manifest.get("mesh_quality"),
        "warnings": manifest.get("warnings", []),
    }


if __name__ == "__main__":
    result = build_asset()
    print("BUILD_RESULT:", result)
