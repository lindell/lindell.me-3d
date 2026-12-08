"""Procedural Blender build script for `vaporwave_palm` (Distant Horizon Landmark).

Builds a stylized low-poly vaporwave palm tree (~3.5m crown span x ~4.6m H)
with a thickened curved 9-segment smoothly tapered trunk, solid crown hub, and
8 broad, vertically thick manifold arching fronds in deep sunset-violet matte
palette so the silhouette stays continuous and crisp at 480x270 distance.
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
ITER_NAME = os.environ.get("REVIEW_ITER", "iter_1")
BLEND_PATH = REPO_ROOT / "assets_src" / ASSET_ID / f"{ASSET_ID}.blend"
EXPORT_PATH = REPO_ROOT / "public" / "assets" / "models" / f"{ASSET_ID}.glb"
REVIEW_DIR = Path(
    os.environ.get(
        "REVIEW_DIR",
        str(REPO_ROOT / ".oneshot" / "reviews" / "assets" / ASSET_ID / "rev_step_02_w2" / ITER_NAME),
    )
)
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
    """Return centerline position along the gracefully curved 3.96m palm trunk."""
    z = t * 3.96
    x = 0.56 * math.sin(t * math.pi * 0.60)
    y = -0.10 * math.sin(t * math.pi * 0.72)
    return Vector((x, y, z))


def trunk_tangent(t: float) -> Vector:
    """Return unit upward tangent along the trunk spine."""
    eps = 0.002
    t0 = max(0.0, t - eps)
    t1 = min(1.0, t + eps)
    return (trunk_spine(t1) - trunk_spine(t0)).normalized()


def trunk_radius(t: float) -> float:
    """Smoothly tapered radius from grounded root flare (0.205m) to sturdy crown (0.112m)."""
    base_taper = 0.175 - 0.063 * (t ** 0.90)
    root_flare = 0.030 * ((1.0 - min(t / 0.18, 1.0)) ** 2.0)
    return base_taper + root_flare


def ring_frame(tangent: Vector) -> tuple[Vector, Vector]:
    """Return orthonormal (u, v) axes in the plane perpendicular to tangent."""
    ref = Vector((0.0, 1.0, 0.0))
    if abs(tangent.dot(ref)) > 0.95:
        ref = Vector((1.0, 0.0, 0.0))
    u = ref.cross(tangent).normalized()
    v = tangent.cross(u).normalized()
    return u, v


def build_trunk(collection: bpy.types.Collection, mat_trunk: bpy.types.Material) -> bpy.types.Object:
    """Build a continuous curved, smoothly tapered 9-segment trunk + crown hub."""
    bm = bmesh.new()
    n_seg = 9
    sides = 8

    ring_verts: list[list[bmesh.types.BMVert]] = []
    for i in range(n_seg + 1):
        t = i / n_seg
        pos = trunk_spine(t)
        # Keep bottom ring strictly horizontal on Z = 0.0
        tan = Vector((0.0, 0.0, 1.0)) if i == 0 else trunk_tangent(t)
        u, v = ring_frame(tan)
        rad = trunk_radius(t)
        rv = []
        for k in range(sides):
            ang = (2.0 * math.pi * k) / sides
            rv.append(bm.verts.new(pos + (u * math.cos(ang) + v * math.sin(ang)) * rad))
        ring_verts.append(rv)

    # Crown hub bulge continuing seamlessly from top trunk ring
    tan_top = trunk_tangent(1.0)
    u_h, v_h = ring_frame(tan_top)
    hub_mid_pos = trunk_spine(1.0) + tan_top * 0.07
    hub_top_pos = trunk_spine(1.0) + tan_top * 0.16
    for pos, rad in ((hub_mid_pos, 0.145), (hub_top_pos, 0.095)):
        rv = []
        for k in range(sides):
            ang = (2.0 * math.pi * k) / sides
            rv.append(bm.verts.new(pos + (u_h * math.cos(ang) + v_h * math.sin(ang)) * rad))
        ring_verts.append(rv)

    # Stitch continuous trunk + hub quads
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

    # Flat bottom cap flush at Z = 0.0
    f_bot = bm.faces.new(list(reversed(ring_verts[0])))
    f_bot.material_index = 0
    f_bot.smooth = False

    # Pointed apex cap inside frond crown
    apex_v = bm.verts.new(hub_top_pos + tan_top * 0.05)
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
    """Evaluate 3D point along a gracefully arching and drooping palm frond spine."""
    r = reach * (s ** 0.92)
    dz = lift * math.sin(s * math.pi * 0.60) - droop * (s ** 2.25)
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
    """Append one closed manifold double-sided feathery notched low-poly palm frond."""
    # (s, half_width, thickness, wing_droop, sweep_along_tangent)
    # Iconic ~3.3:1 palm frond proportions: ~2x wider than original with NO deep
    # V-notches and bold vertical thickness (th + wd ~0.26-0.31m) so it reads as
    # distinct, solid arching palm fronds at 480x270 without petal bloat or 1px dots.
    profile = [
        (0.00, 0.140, 0.200, 0.055, 0.000),  # sturdy base anchored inside crown hub
        (0.16, 0.260, 0.190, 0.145, 0.014),  # inner frond shoulder
        (0.34, 0.305, 0.180, 0.185, 0.020),  # widest sweeping frond mid-blade (~0.61m W)
        (0.50, 0.265, 0.165, 0.165, 0.000),  # subtle shallow leaflet contour (stays solid)
        (0.66, 0.285, 0.155, 0.175, 0.020),  # outer sweeping blade arch
        (0.80, 0.220, 0.130, 0.140, 0.015),  # tapering outer blade
        (0.92, 0.130, 0.095, 0.085, 0.008),  # clean tapered outer end before tip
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

    # Body quads (outermost segment gets subtle tip tint)
    n_rings = len(rings)
    for j in range(n_rings - 1):
        r_a = rings[j]
        r_b = rings[j + 1]
        seg_mat = mat_tip_idx if j == n_rings - 2 else mat_main_idx
        for k in range(4):
            kn = (k + 1) % 4
            f = bm.faces.new((r_a[k], r_a[kn], r_b[kn], r_b[k]))
            f.material_index = seg_mat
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
    """Build 8 wide, gracefully arching & drooping palm fronds (~3.3m span, ~1.4m drape)."""
    bm = bmesh.new()
    crown_origin = trunk_spine(1.0) + Vector((0.0, 0.0, 0.04))

    # 4 wide outer sweeping fronds (~3.7m crown span)
    outer_specs = [
        (10.0, 1.90, 0.52, 1.22, 1.02),
        (100.0, 1.84, 0.54, 1.18, 1.00),
        (192.0, 1.92, 0.50, 1.24, 1.02),
        (282.0, 1.86, 0.53, 1.20, 1.00),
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

    # 4 upper arching crown fronds peaking around ~4.60m H with cohesive canopy fill
    upper_origin = crown_origin + Vector((0.0, 0.0, 0.07))
    upper_specs = [
        (56.0, 1.62, 0.74, 1.06, 0.96),
        (146.0, 1.66, 0.72, 1.08, 0.98),
        (236.0, 1.60, 0.76, 1.04, 0.96),
        (326.0, 1.64, 0.73, 1.07, 0.98),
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
        samples=24,
        backdrop_hex="#F8A9C2",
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
