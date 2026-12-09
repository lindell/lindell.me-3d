"""Deterministic Blender build script for the Hero interactive prop `retro_speaker`.

Usage:
    Run inside `execute_blender_code_for_cli` or via:
    blender --background --python /home/lindell/DevZone/lindell_me_3d/assets_src/retro_speaker/build.py
"""
from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
ASSET_ID = "retro_speaker"
BLEND_PATH = Path(__file__).resolve().parent / f"{ASSET_ID}.blend"
EXPORT_PATH = REPO_ROOT / "public" / "assets" / "models" / f"{ASSET_ID}.glb"
DEFAULT_REVIEW_DIR = (
    REPO_ROOT
    / ".oneshot"
    / "features"
    / "003_speaker_dial"
    / "reviews"
    / "assets"
    / ASSET_ID
    / "rev_step_02"
    / "iter_3"
)


def _resolve_review_dir() -> Path:
    env_dir = os.environ.get("RETRO_SPEAKER_REVIEW_DIR")
    if env_dir:
        return Path(env_dir)
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    for idx, arg in enumerate(argv):
        if arg == "--review-dir" and idx + 1 < len(argv):
            return Path(argv[idx + 1])
        if arg.startswith("--review-dir="):
            return Path(arg.split("=", 1)[1])
    return DEFAULT_REVIEW_DIR


REVIEW_DIR = _resolve_review_dir()

SKILL_SCRIPTS = Path("/home/lindell/.gemini/config/skills/iterate-three/scripts")
if str(SKILL_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SKILL_SCRIPTS))

import inspect_glb  # noqa: E402
import review_studio  # noqa: E402


# Exact shared dimensions & coordinates (Blender Z-up, front facing -Y -> Three.js +Z)
SPEAKER_W = 0.156
SPEAKER_D = 0.150
SPEAKER_H = 0.296
FOOT_H = 0.005

HALF_W = SPEAKER_W * 0.5       # 0.0780
HALF_D = SPEAKER_D * 0.5       # 0.0750
CAB_Z0 = FOOT_H                # 0.0050
CAB_Z1 = SPEAKER_H             # 0.2960

DIAL_X = -0.022
DIAL_Z = 0.068
LED_X = 0.043
LED_Z = 0.092

DIAL_PIVOT_BLENDER = (DIAL_X, -HALF_D, DIAL_Z)
LED_CENTER_BLENDER = (LED_X, -(HALF_D + 0.001), LED_Z)


def _clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _get_or_create_collection(name: str) -> bpy.types.Collection:
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def _make_material(
    name: str,
    hex_color: str,
    roughness: float = 0.65,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = review_studio.srgb_hex_to_linear(hex_color)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission_hex is not None and emission_strength > 0.0:
            em_col = review_studio.srgb_hex_to_linear(emission_hex)
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = em_col
            elif "Emission" in bsdf.inputs:
                bsdf.inputs["Emission"].default_value = em_col
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def _create_mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    collection: bpy.types.Collection,
    materials: list[bpy.types.Material],
    location: tuple[float, float, float] = (0.0, 0.0, 0.0),
    smooth: bool = False,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    non_manifold = [e for e in bm.edges if len(e.link_faces) != 2]
    if non_manifold:
        raise RuntimeError(f"{name}: found {len(non_manifold)} non-manifold/boundary edges!")
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for mat in materials:
        mesh.materials.append(mat)

    for poly in mesh.polygons:
        poly.use_smooth = smooth

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    collection.objects.link(obj)
    return obj


def _subdivide_long_edges_on_bm(bm: bmesh.types.BMesh, max_edge_len: float) -> None:
    """Subdivide axis-aligned long edges cleanly via grid cuts so bevel strips stay well below aspect 18."""
    for axis_idx in (0, 1, 2):
        if not bm.verts:
            continue
        while True:
            long_axis_edges = []
            for e in bm.edges:
                d = e.verts[1].co - e.verts[0].co
                if d.length > max_edge_len and abs(d[axis_idx]) > 0.85 * d.length:
                    long_axis_edges.append(e)
            if not long_axis_edges:
                break
            longest = max(long_axis_edges, key=lambda ed: (ed.verts[1].co - ed.verts[0].co).length)
            mid_val = 0.5 * (longest.verts[0].co[axis_idx] + longest.verts[1].co[axis_idx])
            plane_co = Vector((0.0, 0.0, 0.0))
            plane_no = Vector((0.0, 0.0, 0.0))
            plane_co[axis_idx] = mid_val
            plane_no[axis_idx] = 1.0
            geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=plane_co, plane_no=plane_no)


def _add_box_to_bm(
    bm: bmesh.types.BMesh,
    x0: float,
    x1: float,
    y0: float,
    y1: float,
    z0: float,
    z1: float,
    mat_idx: int = 0,
    bevel_offset: float = 0.0,
    max_strip_len: float = 0.0,
) -> list[bmesh.types.BMFace]:
    local_bm = bmesh.new()
    coords = [
        (x0, y0, z0),
        (x1, y0, z0),
        (x1, y1, z0),
        (x0, y1, z0),
        (x0, y0, z1),
        (x1, y0, z1),
        (x1, y1, z1),
        (x0, y1, z1),
    ]
    verts = [local_bm.verts.new(c) for c in coords]
    face_indices = [
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (2, 3, 7, 6),
        (0, 4, 7, 3),
        (1, 2, 6, 5),
    ]
    for f_idx in face_indices:
        f = local_bm.faces.new([verts[i] for i in f_idx])
        f.material_index = mat_idx

    if bevel_offset > 0.0:
        res = bmesh.ops.bevel(
            local_bm,
            geom=list(local_bm.edges),
            offset=bevel_offset,
            offset_type="OFFSET",
            segments=1,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
        for f in res.get("faces", []):
            f.material_index = mat_idx

    if max_strip_len > 0.0:
        _subdivide_long_edges_on_bm(local_bm, max_strip_len)

    for f in local_bm.faces:
        f.material_index = mat_idx

    vert_map = {v: bm.verts.new(v.co) for v in local_bm.verts}
    out_faces = []
    for f in local_bm.faces:
        nf = bm.faces.new([vert_map[v] for v in f.verts])
        nf.material_index = f.material_index
        out_faces.append(nf)
    local_bm.free()
    return out_faces


def _bridge_loops(
    bm: bmesh.types.BMesh,
    ra: list[bmesh.types.BMVert],
    rb: list[bmesh.types.BMVert],
    mat_idx: int,
) -> None:
    n = len(ra)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new([ra[i], ra[j], rb[j], rb[i]])
        f.material_index = mat_idx


def _cap_ring_with_center(
    bm: bmesh.types.BMesh,
    ring: list[bmesh.types.BMVert],
    center_co: tuple[float, float, float],
    mat_idx: int,
    reverse_winding: bool = False,
) -> None:
    """Cap a planar perimeter ring cleanly with a center vertex to avoid N-gon ear-fan slivers."""
    vc = bm.verts.new(center_co)
    n = len(ring)
    for i in range(n):
        j = (i + 1) % n
        verts = [ring[j], ring[i], vc] if reverse_winding else [ring[i], ring[j], vc]
        f = bm.faces.new(verts)
        f.material_index = mat_idx


def _build_cabinet_shell_to_bm(
    bm: bmesh.types.BMesh,
    mat_body_idx: int,
    mat_shaded_idx: int,
    mat_bezel_dark_idx: int,
    mat_recess_idx: int,
) -> None:
    """Build manifold chamfered cabinet shell with recessed grille, dial well, and plain rear face."""
    ch_f = 0.0075
    ch_b = 0.0110

    # Front chamfered face bounds (Y = -HALF_D = -0.0750)
    fx0, fx1 = -HALF_W + ch_f, HALF_W - ch_f     # -0.0705 .. +0.0705
    fz0, fz1 = CAB_Z0 + ch_f, CAB_Z1 - ch_f      #  0.0125 ..  0.2885
    y_front = -HALF_D

    # Build the flat front panel on Y = -0.0750 around two clean cutouts:
    # 1) Upper grille aperture: X in [-0.0525, +0.0525], Z in [0.128, 0.258]
    # 2) Lower dial well square: centered at (DIAL_X=-0.022, DIAL_Z=0.068), half-size 0.036
    gx0, gx1 = -0.0525, 0.0525
    gz0, gz1 = 0.128, 0.258
    gz_c1, gz_mid, gz_c3 = 0.1605, 0.1930, 0.2255

    dx_c, dz_c = DIAL_X, DIAL_Z
    hs = 0.036
    dsx0, dsx1 = dx_c - hs, dx_c + hs          # -0.058 .. +0.014
    dsz0, dsz1 = dz_c - hs, dz_c + hs          #  0.032 ..  0.104
    dx_ml, dx_mr = dx_c - 0.5 * hs, dx_c + 0.5 * hs  # -0.040, -0.004
    dz_mb, dz_mt = dz_c - 0.5 * hs, dz_c + 0.5 * hs  #  0.050,  0.086

    v_front: dict[tuple[float, float], bmesh.types.BMVert] = {}

    def vf(x: float, z: float) -> bmesh.types.BMVert:
        key = (round(x, 6), round(z, 6))
        if key not in v_front:
            v_front[key] = bm.verts.new((key[0], y_front, key[1]))
        return v_front[key]

    def add_front_quad(x_a: float, x_b: float, z_a: float, z_b: float, m_idx: int = mat_body_idx) -> None:
        # Counter-clockwise when viewed from -Y (normal points -Y): (x_a,z_a)->(x_a,z_b)->(x_b,z_b)->(x_b,z_a)
        f = bm.faces.new([vf(x_a, z_a), vf(x_a, z_b), vf(x_b, z_b), vf(x_b, z_a)])
        f.material_index = m_idx

    # Top band above grille: Z in [0.258, 0.2885]
    x_top_cuts = [fx0, gx0, 0.0, gx1, fx1]
    for i in range(len(x_top_cuts) - 1):
        add_front_quad(x_top_cuts[i], x_top_cuts[i + 1], gz1, fz1)

    # Grille left & right flanking bands: Z in [0.128, 0.258]
    for za, zb in ((gz0, gz_c1), (gz_c1, gz_mid), (gz_mid, gz_c3), (gz_c3, gz1)):
        add_front_quad(fx0, gx0, za, zb)
        add_front_quad(gx1, fx1, za, zb)

    # Strip Z in [dsz1 (0.104), gz0 (0.128)] bridging dial square top edge to grille bottom edge (zero T-junctions)
    f = bm.faces.new([vf(fx0, dsz1), vf(fx0, gz0), vf(gx0, gz0), vf(dsx0, dsz1)])
    f.material_index = mat_body_idx
    f = bm.faces.new([vf(dsx0, dsz1), vf(gx0, gz0), vf(dx_ml, dsz1)])
    f.material_index = mat_body_idx
    f = bm.faces.new([vf(dx_ml, dsz1), vf(gx0, gz0), vf(0.0, gz0), vf(dx_c, dsz1)])
    f.material_index = mat_body_idx
    f = bm.faces.new([vf(dx_c, dsz1), vf(0.0, gz0), vf(dx_mr, dsz1)])
    f.material_index = mat_body_idx
    f = bm.faces.new([vf(dx_mr, dsz1), vf(0.0, gz0), vf(dsx1, dsz1)])
    f.material_index = mat_body_idx
    f = bm.faces.new([vf(dsx1, dsz1), vf(0.0, gz0), vf(gx1, gz0), vf(gx1, dsz1)])
    f.material_index = mat_body_idx
    add_front_quad(gx1, fx1, dsz1, gz0)

    # Left of dial square: X in [fx0, dsx0], matching every Z node on dial square left edge
    z_left_cuts = [fz0, dsz0, dz_mb, dz_c, dz_mt, dsz1]
    for i in range(len(z_left_cuts) - 1):
        add_front_quad(fx0, dsx0, z_left_cuts[i], z_left_cuts[i + 1])

    # Below dial square: Z in [fz0, dsz0], matching every X node on dial square bottom edge
    x_bot_cuts = [fx0, dsx0, dx_ml, dx_c, dx_mr, dsx1, gx1, fx1]
    for i in range(1, len(x_bot_cuts) - 1):
        add_front_quad(x_bot_cuts[i], x_bot_cuts[i + 1], fz0, dsz0)

    # Right of dial square: X in [dsx1, gx1, fx1], matching every Z node on dial square right edge
    z_right_cuts = [dsz0, dz_mb, dz_c, dz_mt, dsz1]
    for i in range(len(z_right_cuts) - 1):
        add_front_quad(dsx1, gx1, z_right_cuts[i], z_right_cuts[i + 1])
        add_front_quad(gx1, fx1, z_right_cuts[i], z_right_cuts[i + 1])

    # Dial Square-to-Circle Transition (16 perimeter vertices on square -> 16 circle vertices)
    sq_pts = [
        (dx_c, dsz1),      # 0: top center
        (dx_mr, dsz1),     # 1: top-right-mid
        (dsx1, dsz1),      # 2: top-right corner
        (dsx1, dz_mt),     # 3: right-upper-mid
        (dsx1, dz_c),      # 4: right center
        (dsx1, dz_mb),     # 5: right-lower-mid
        (dsx1, dsz0),      # 6: bottom-right corner
        (dx_mr, dsz0),     # 7: bottom-right-mid
        (dx_c, dsz0),      # 8: bottom center
        (dx_ml, dsz0),     # 9: bottom-left-mid
        (dsx0, dsz0),      # 10: bottom-left corner
        (dsx0, dz_mb),     # 11: left-lower-mid
        (dsx0, dz_c),      # 12: left center
        (dsx0, dz_mt),     # 13: left-upper-mid
        (dsx0, dsz1),      # 14: top-left corner
        (dx_ml, dsz1),     # 15: top-left-mid
    ]
    n_well = len(sq_pts)
    sq_verts = [vf(px, pz) for px, pz in sq_pts]

    r_well_outer = 0.0305
    r_well_inner = 0.0292
    well_rim_outer: list[bmesh.types.BMVert] = []
    well_rim_chamfer: list[bmesh.types.BMVert] = []
    well_rim_back: list[bmesh.types.BMVert] = []

    for i in range(n_well):
        ang = (2.0 * math.pi * i) / n_well
        cx_u = math.sin(ang)
        cz_u = math.cos(ang)
        well_rim_outer.append(bm.verts.new((dx_c + r_well_outer * cx_u, y_front, dz_c + r_well_outer * cz_u)))
        well_rim_chamfer.append(bm.verts.new((dx_c + r_well_inner * cx_u, y_front + 0.0018, dz_c + r_well_inner * cz_u)))
        well_rim_back.append(bm.verts.new((dx_c + r_well_inner * cx_u, y_front + 0.0095, dz_c + r_well_inner * cz_u)))

    for i in range(n_well):
        j = (i + 1) % n_well
        bm.faces.new([sq_verts[i], well_rim_outer[i], well_rim_outer[j], sq_verts[j]]).material_index = mat_body_idx
        bm.faces.new([well_rim_outer[i], well_rim_chamfer[i], well_rim_chamfer[j], well_rim_outer[j]]).material_index = mat_bezel_dark_idx
        bm.faces.new([well_rim_chamfer[i], well_rim_back[i], well_rim_back[j], well_rim_chamfer[j]]).material_index = mat_bezel_dark_idx
    _cap_ring_with_center(bm, well_rim_back, (dx_c, y_front + 0.0095, dz_c), mat_bezel_dark_idx)

    # Upper Grille Aperture Recess:
    gr_outer = [
        vf(gx0, gz0),
        vf(0.0, gz0),
        vf(gx1, gz0),
        vf(gx1, gz_c1),
        vf(gx1, gz_mid),
        vf(gx1, gz_c3),
        vf(gx1, gz1),
        vf(0.0, gz1),
        vf(gx0, gz1),
        vf(gx0, gz_c3),
        vf(gx0, gz_mid),
        vf(gx0, gz_c1),
    ]
    ix0, ix1 = -0.0485, 0.0485
    iz0, iz1 = 0.132, 0.254
    iz_c1, iz_mid, iz_c3 = 0.1625, 0.1930, 0.2235
    gr_mid_pts = [
        (ix0, iz0), (0.0, iz0), (ix1, iz0), (ix1, iz_c1), (ix1, iz_mid), (ix1, iz_c3),
        (ix1, iz1), (0.0, iz1), (ix0, iz1), (ix0, iz_c3), (ix0, iz_mid), (ix0, iz_c1),
    ]
    gr_chamfer = [bm.verts.new((px, y_front + 0.0035, pz)) for px, pz in gr_mid_pts]
    gr_back = [bm.verts.new((px, y_front + 0.0210, pz)) for px, pz in gr_mid_pts]

    for i in range(len(gr_outer)):
        j = (i + 1) % len(gr_outer)
        bm.faces.new([gr_outer[i], gr_chamfer[i], gr_chamfer[j], gr_outer[j]]).material_index = mat_bezel_dark_idx
        bm.faces.new([gr_chamfer[i], gr_back[i], gr_back[j], gr_chamfer[j]]).material_index = mat_bezel_dark_idx
    _cap_ring_with_center(bm, gr_back, (0.0, y_front + 0.0210, gz_mid), mat_bezel_dark_idx)

    # Outer Front Perimeter Loop (shared with front face edges) -> Clean Side Walls & Plain Chamfered Back
    front_perim = [
        vf(fx0, fz0),
        vf(dsx0, fz0),
        vf(dx_ml, fz0),
        vf(dx_c, fz0),
        vf(dx_mr, fz0),
        vf(dsx1, fz0),
        vf(gx1, fz0),
        vf(fx1, fz0),
        vf(fx1, dsz0),
        vf(fx1, dz_mb),
        vf(fx1, dz_c),
        vf(fx1, dz_mt),
        vf(fx1, dsz1),
        vf(fx1, gz0),
        vf(fx1, gz_c1),
        vf(fx1, gz_mid),
        vf(fx1, gz_c3),
        vf(fx1, gz1),
        vf(fx1, fz1),
        vf(gx1, fz1),
        vf(0.0, fz1),
        vf(gx0, fz1),
        vf(fx0, fz1),
        vf(fx0, gz1),
        vf(fx0, gz_c3),
        vf(fx0, gz_mid),
        vf(fx0, gz_c1),
        vf(fx0, gz0),
        vf(fx0, dsz1),
        vf(fx0, dz_mt),
        vf(fx0, dz_c),
        vf(fx0, dz_mb),
        vf(fx0, dsz0),
    ]

    def make_mapped_ring(x0: float, x1: float, z0: float, z1: float, y_val: float) -> list[bmesh.types.BMVert]:
        ring: list[bmesh.types.BMVert] = []
        for v in front_perim:
            ux = (v.co.x - fx0) / (fx1 - fx0)
            uz = (v.co.z - fz0) / (fz1 - fz0)
            ring.append(bm.verts.new((x0 + (x1 - x0) * ux, y_val, z0 + (z1 - z0) * uz)))
        return ring

    # Front outer chamfer -> smooth flush side walls (no recessed side-seam dashes) -> rear chamfer -> plain back cap
    r_f_side = make_mapped_ring(-HALF_W, HALF_W, CAB_Z0, CAB_Z1, y_front + ch_f)
    r_mid_a = make_mapped_ring(-HALF_W, HALF_W, CAB_Z0, CAB_Z1, -0.0240)
    r_mid_b = make_mapped_ring(-HALF_W, HALF_W, CAB_Z0, CAB_Z1, 0.0200)
    r_b_side = make_mapped_ring(-HALF_W, HALF_W, CAB_Z0, CAB_Z1, HALF_D - ch_b)
    r_b_ch = make_mapped_ring(-HALF_W + ch_b, HALF_W - ch_b, CAB_Z0 + ch_b, CAB_Z1 - ch_b, HALF_D)

    _bridge_loops(bm, front_perim, r_f_side, mat_body_idx)
    _bridge_loops(bm, r_f_side, r_mid_a, mat_body_idx)
    _bridge_loops(bm, r_mid_a, r_mid_b, mat_body_idx)
    _bridge_loops(bm, r_mid_b, r_b_side, mat_body_idx)
    _bridge_loops(bm, r_b_side, r_b_ch, mat_body_idx)

    # Completely plain smooth chamfered back face (2-pole spine keeps every triangle aspect < 10)
    vb_bot = bm.verts.new((0.0, HALF_D, 0.088))
    vb_top = bm.verts.new((0.0, HALF_D, 0.212))
    n_rb = len(r_b_ch)
    for i in range(n_rb):
        j = (i + 1) % n_rb
        if i <= 13 or i >= 26:
            bm.faces.new([r_b_ch[j], r_b_ch[i], vb_bot]).material_index = mat_body_idx
        elif i == 14:
            bm.faces.new([r_b_ch[15], r_b_ch[14], vb_bot]).material_index = mat_body_idx
            bm.faces.new([vb_top, r_b_ch[15], vb_bot]).material_index = mat_body_idx
        elif i == 25:
            bm.faces.new([r_b_ch[26], r_b_ch[25], vb_top]).material_index = mat_body_idx
            bm.faces.new([vb_bot, r_b_ch[26], vb_top]).material_index = mat_body_idx
        else:
            bm.faces.new([r_b_ch[j], r_b_ch[i], vb_top]).material_index = mat_body_idx


def _build_grille_driver_and_louvers(
    bm: bmesh.types.BMesh,
    mat_bezel_dark_idx: int,
    mat_recess_idx: int,
) -> None:
    """Build recessed circular speaker cone shadow and 8 bold horizontal louver slats."""
    # 1. Recessed circular speaker cone shadow behind slats (centered at X=0, Z=0.193)
    cx, cz = 0.0, 0.1930
    sides = 16
    r_outer = 0.0455
    r_mid = 0.0395
    r_cone_in = 0.0145

    ring_back: list[bmesh.types.BMVert] = []
    ring_rim: list[bmesh.types.BMVert] = []
    ring_dish: list[bmesh.types.BMVert] = []
    ring_cap: list[bmesh.types.BMVert] = []

    y_back = -HALF_D + 0.0210  # -0.0540 (recessed cleanly behind slats so louvers read crisply)
    for i in range(sides):
        ang = (2.0 * math.pi * i) / sides
        dx, dz = math.cos(ang), math.sin(ang)
        ring_back.append(bm.verts.new((cx + r_outer * dx, y_back + 0.0002, cz + r_outer * dz)))
        ring_rim.append(bm.verts.new((cx + r_mid * dx, y_back - 0.0045, cz + r_mid * dz)))
        ring_dish.append(bm.verts.new((cx + r_cone_in * dx, y_back - 0.0015, cz + r_cone_in * dz)))
        ring_cap.append(bm.verts.new((cx + r_cone_in * 0.65 * dx, y_back - 0.0032, cz + r_cone_in * 0.65 * dz)))

    v_center = bm.verts.new((cx, y_back - 0.0038, cz))

    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new([ring_back[i], ring_back[j], ring_rim[j], ring_rim[i]]).material_index = mat_recess_idx
        bm.faces.new([ring_rim[i], ring_rim[j], ring_dish[j], ring_dish[i]]).material_index = mat_recess_idx
        bm.faces.new([ring_dish[i], ring_dish[j], ring_cap[j], ring_cap[i]]).material_index = mat_recess_idx
        bm.faces.new([ring_cap[i], ring_cap[j], v_center]).material_index = mat_recess_idx
    _cap_ring_with_center(bm, ring_back, (cx, y_back + 0.0002, cz), mat_recess_idx, reverse_winding=True)

    # 2. 8 bold evenly-spaced horizontal louver slats (0.0082m height > 0.0073m gap, pitch 0.0155m)
    num_slats = 8
    z_first = 0.1388
    z_last = 0.2473
    pitch = (z_last - z_first) / (num_slats - 1)  # 0.0155m
    slat_x0, slat_x1 = -0.0498, 0.0498            # embedded slightly into +/-0.0485 side walls
    x_segs = 4
    xs = [slat_x0 + (slat_x1 - slat_x0) * (k / x_segs) for k in range(x_segs + 1)]

    # 5-point profile (total height 0.0082m): slightly upward-angled front catch-light face + 45-deg upward bevel
    y_slat_f = -HALF_D + 0.0008  # -0.0742
    y_slat_r = -HALF_D + 0.0105  # -0.0645
    slat_profile_yz = [
        (y_slat_f, -0.0041),          # front-bottom
        (y_slat_r, -0.0026),          # rear-bottom
        (y_slat_r, +0.0041),          # rear-top (flat top catches overhead key light)
        (y_slat_f + 0.0032, +0.0041), # front-top crest
        (y_slat_f + 0.0006, +0.0015), # front-top catch-light chamfer start
    ]
    n_prof = len(slat_profile_yz)

    for s_idx in range(num_slats):
        zc = z_first + s_idx * pitch
        rings: list[list[bmesh.types.BMVert]] = []
        for xv in xs:
            ring = [bm.verts.new((xv, py, zc + pz)) for py, pz in slat_profile_yz]
            rings.append(ring)

        for k in range(x_segs):
            ra, rb = rings[k], rings[k + 1]
            for c in range(n_prof):
                nc = (c + 1) % n_prof
                bm.faces.new([ra[c], ra[nc], rb[nc], rb[c]]).material_index = mat_bezel_dark_idx

        bm.faces.new(list(reversed(rings[0]))).material_index = mat_bezel_dark_idx
        bm.faces.new(rings[-1]).material_index = mat_bezel_dark_idx


def _build_rubber_feet_to_bm(
    bm: bmesh.types.BMesh,
    mat_foot_idx: int,
) -> None:
    """Build 4 dark rubber feet pads tucked at the 4 bottom corners flush at Z = 0.0."""
    foot_hw = 0.0110
    foot_hd = 0.0110
    z_bot = 0.0
    z_top = CAB_Z0 + 0.0010  # embedded 0.001m into cabinet bottom at Z=0.005

    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cx = sx * (HALF_W - 0.0210)
            cy = sy * (HALF_D - 0.0210)
            _add_box_to_bm(
                bm,
                cx - foot_hw,
                cx + foot_hw,
                cy - foot_hd,
                cy + foot_hd,
                z_bot,
                z_top,
                mat_idx=mat_foot_idx,
                bevel_offset=0.0,
            )


def _build_speaker_body(
    col: bpy.types.Collection,
    mat_body: bpy.types.Material,
    mat_shaded: bpy.types.Material,
    mat_bezel_dark: bpy.types.Material,
    mat_recess: bpy.types.Material,
    mat_foot: bpy.types.Material,
) -> bpy.types.Object:
    bm = bmesh.new()
    _build_cabinet_shell_to_bm(
        bm,
        mat_body_idx=0,
        mat_shaded_idx=1,
        mat_bezel_dark_idx=2,
        mat_recess_idx=3,
    )
    _build_grille_driver_and_louvers(
        bm,
        mat_bezel_dark_idx=2,
        mat_recess_idx=3,
    )
    _build_rubber_feet_to_bm(bm, mat_foot_idx=4)

    return _create_mesh_object(
        "SpeakerBody",
        bm,
        col,
        [mat_body, mat_shaded, mat_bezel_dark, mat_recess, mat_foot],
        location=(0.0, 0.0, 0.0),
        smooth=False,
    )


def _build_speaker_dial(
    col: bpy.types.Collection,
    mat_body: bpy.types.Material,
    mat_shaded: bpy.types.Material,
    mat_recess: bpy.types.Material,
) -> bpy.types.Object:
    """Build 12-sided faceted SpeakerDial with local origin at shaft pivot and 12 o'clock (+Z) indicator groove."""
    bm = bmesh.new()

    sides = 12
    r_shaft = 0.0270
    r_base = 0.0285
    r_shoulder = 0.0278
    r_face = 0.0245

    y_shaft = 0.0040   # extends +0.004m inside recessed dial well -> zero gap during -0.0045m recoil
    y_base = 0.0000
    y_shoulder = -0.0165
    y_face = -0.0200
    y_groove = -0.0155  # 0.0045m recessed behind y_face, strictly behind y_shoulder -> 100% convex planar walls

    # Top facet spans angles +105 deg to +75 deg (half-width at r_face = 0.00634m).
    # Groove half-width gw = 0.0046m (0.0092m total width) extends deep to g_z_inner = 0.0030m.
    gw = 0.0046
    g_z_inner = 0.0030

    def make_knob_ring(r: float, y_val: float, y_notch: float | None = None) -> list[bmesh.types.BMVert]:
        z_top = r * math.cos(math.radians(15.0))
        pts: list[tuple[float, float, float]] = []
        for k in range(sides):
            ang = math.radians(75.0 - k * 30.0)
            pts.append((r * math.cos(ang), y_val, r * math.sin(ang)))
        yn = y_notch if y_notch is not None else y_val
        pts.append((-gw, yn, z_top))
        pts.append((+gw, yn, z_top))
        return [bm.verts.new(p) for p in pts]

    # Note: indices 12=(-gw), 13=(+gw), 0=(75 deg), ..., 11=(105 deg)
    r0_shaft = make_knob_ring(r_shaft, y_shaft)
    r1_base = make_knob_ring(r_base, y_base)
    r2_shld = make_knob_ring(r_shoulder, y_shoulder)
    r3_face = make_knob_ring(r_face, y_face)

    # Outer side walls (14 segments around perimeter)
    _bridge_loops(bm, r0_shaft, r1_base, mat_idx=1)   # Mat_Speaker_Shaded rear collar
    _bridge_loops(bm, r1_base, r2_shld, mat_idx=0)    # Mat_Speaker_Body main faceted wall
    _cap_ring_with_center(bm, r0_shaft, (0.0, y_shaft, 0.0), mat_idx=1, reverse_winding=True)

    # Front chamfer ring (r2_shld -> r3_face), WITH groove carved through the top-center chamfer segment!
    # Perimeter segment i -> (i+1)%14:
    # - segment 11->12: 105 deg (-X) to (-gw) -> normal chamfer (Mat_Speaker_Body)
    # - segment 12->13: (-gw) to (+gw) -> RECESS notch floor/bevel!
    # - segment 13->0: (+gw) to 75 deg (+X) -> normal chamfer (Mat_Speaker_Body)
    z_top_shld = r_shoulder * math.cos(math.radians(15.0))
    z_top_face = r_face * math.cos(math.radians(15.0))
    v_ch_l = bm.verts.new((-gw, y_groove, z_top_shld))
    v_ch_r = bm.verts.new((+gw, y_groove, z_top_shld))
    v_fc_l = bm.verts.new((-gw, y_groove, z_top_face))
    v_fc_r = bm.verts.new((+gw, y_groove, z_top_face))
    v_in_l = bm.verts.new((-gw, y_groove, g_z_inner))
    v_in_r = bm.verts.new((+gw, y_groove, g_z_inner))

    v_top_l = bm.verts.new((-gw, y_face, g_z_inner))
    v_top_r = bm.verts.new((+gw, y_face, g_z_inner))

    n_perim = len(r2_shld)
    for i in range(n_perim):
        j = (i + 1) % n_perim
        if i == 12:
            # Groove cuts into the chamfer between (-gw) and (+gw)
            # Left wall of chamfer notch: r2_shld[12] -> r3_face[12] -> v_fc_l -> v_ch_l
            bm.faces.new([r2_shld[12], r3_face[12], v_fc_l, v_ch_l]).material_index = 2
            # Right wall of chamfer notch: v_ch_r -> v_fc_r -> r3_face[13] -> r2_shld[13]
            bm.faces.new([v_ch_r, v_fc_r, r3_face[13], r2_shld[13]]).material_index = 2
            # Sloped floor of chamfer notch: v_ch_l -> v_fc_l -> v_fc_r -> v_ch_r
            bm.faces.new([v_ch_l, v_fc_l, v_fc_r, v_ch_r]).material_index = 2
            # Back lip of chamfer notch: r2_shld[12] -> v_ch_l -> v_ch_r -> r2_shld[13]
            bm.faces.new([r2_shld[12], v_ch_l, v_ch_r, r2_shld[13]]).material_index = 2
        else:
            bm.faces.new([r2_shld[i], r2_shld[j], r3_face[j], r3_face[i]]).material_index = 0

    # Front face of knob (flat 12-sided face with crisp vertical groove at 12 o'clock)
    # Interior groove trench (from v_fc_l/r down to v_in_l/r at y_groove)
    bm.faces.new([v_fc_l, v_in_l, v_in_r, v_fc_r]).material_index = 2
    bm.faces.new([r3_face[12], v_top_l, v_in_l, v_fc_l]).material_index = 2
    bm.faces.new([v_fc_r, v_in_r, v_top_r, r3_face[13]]).material_index = 2
    bm.faces.new([v_top_l, v_top_r, v_in_r, v_in_l]).material_index = 2

    # Cap remaining front face cleanly around (v_top_l, v_top_r) and lower cap vertex (0, y_face, -0.0080)
    # Every face uses uniform CCW winding (normal strictly -Y) and wide aspect ratios (zero slivers).
    v_fc_low = bm.verts.new((0.0, y_face, -0.0080))
    # Left of groove (explicit diagonal r3_face[11] -> v_top_l keeps every triangle aspect < 12)
    bm.faces.new([r3_face[12], r3_face[11], v_top_l]).material_index = 0
    bm.faces.new([r3_face[11], r3_face[10], v_top_l]).material_index = 0
    bm.faces.new([v_top_l, r3_face[10], r3_face[9]]).material_index = 0
    bm.faces.new([v_top_l, r3_face[9], r3_face[8]]).material_index = 0
    bm.faces.new([v_top_l, r3_face[8], v_fc_low]).material_index = 0
    # Center below groove
    bm.faces.new([v_top_l, v_fc_low, v_top_r]).material_index = 0
    # Right of groove (explicit diagonal r3_face[0] -> v_top_r keeps every triangle aspect < 12)
    bm.faces.new([r3_face[13], v_top_r, r3_face[0]]).material_index = 0
    bm.faces.new([r3_face[0], v_top_r, r3_face[1]]).material_index = 0
    bm.faces.new([v_top_r, r3_face[2], r3_face[1]]).material_index = 0
    bm.faces.new([v_top_r, r3_face[3], r3_face[2]]).material_index = 0
    bm.faces.new([v_top_r, v_fc_low, r3_face[3]]).material_index = 0
    # Bottom fan across segments 3..7 (from -15 deg to -165 deg)
    for i in range(3, 8):
        bm.faces.new([v_fc_low, r3_face[i + 1], r3_face[i]]).material_index = 0

    return _create_mesh_object(
        "SpeakerDial",
        bm,
        col,
        [mat_body, mat_shaded, mat_recess],
        location=DIAL_PIVOT_BLENDER,
        smooth=False,
    )


def _build_speaker_led(
    col: bpy.types.Collection,
    mat_led: bpy.types.Material,
) -> bpy.types.Object:
    """Build 8-sided chamfered/domed emissive SpeakerLED centered at local (0,0,0)."""
    bm = bmesh.new()
    sides = 8
    r_body = 0.0072
    r_bevel = 0.0056
    r_dome = 0.0028

    # Object origin at (0.043, -0.0760, 0.092); local Y in [+0.0045, -0.0045] -> world Y in [-0.0715, -0.0805]
    y_back = 0.0045
    y_shld = -0.0012
    y_bevel = -0.0028
    y_dome = -0.0040
    y_tip = -0.0045

    def make_ring(r: float, y_v: float) -> list[bmesh.types.BMVert]:
        pts = []
        for i in range(sides):
            ang = (2.0 * math.pi * i) / sides + math.pi / sides
            pts.append(bm.verts.new((r * math.cos(ang), y_v, r * math.sin(ang))))
        return pts

    rb = make_ring(r_body, y_back)
    rs = make_ring(r_body, y_shld)
    rv = make_ring(r_bevel, y_bevel)
    rd = make_ring(r_dome, y_dome)
    vt = bm.verts.new((0.0, y_tip, 0.0))

    _bridge_loops(bm, rb, rs, mat_idx=0)
    _bridge_loops(bm, rs, rv, mat_idx=0)
    _bridge_loops(bm, rv, rd, mat_idx=0)
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new([rd[i], rd[j], vt]).material_index = 0
    bm.faces.new(list(reversed(rb))).material_index = 0

    return _create_mesh_object(
        "SpeakerLED",
        bm,
        col,
        [mat_led],
        location=LED_CENTER_BLENDER,
        smooth=False,
    )


def _render_dial_pose_verification(
    asset_objs: list[bpy.types.Object],
    dial_obj: bpy.types.Object,
    led_obj: bpy.types.Object,
    mat_led: bpy.types.Material,
    output_dir: Path,
) -> list[str]:
    """Render verification shots showing OFF (+145 deg + red LED) and ON (-45 deg + green LED + recoil) poses."""
    extra_renders: list[str] = []
    orig_loc = dial_obj.location.copy()
    orig_rot = dial_obj.rotation_euler.copy()
    bsdf = mat_led.node_tree.nodes.get("Principled BSDF")
    orig_base = tuple(bsdf.inputs["Base Color"].default_value) if bsdf else None
    orig_em = tuple(bsdf.inputs["Emission Color"].default_value) if bsdf else None

    scene = bpy.context.scene
    cam_obj = bpy.data.objects.get("_ReviewCamera")
    cam_data = cam_obj.data if cam_obj else None
    if cam_obj is None or cam_data is None:
        return extra_renders

    studio_objs = set(bpy.data.collections.get("_ReviewStudio").objects)
    clean_assets = [o for o in asset_objs if o not in studio_objs and o.type == "MESH"]
    bb_min, bb_max = review_studio._compute_world_bbox(clean_assets)
    center = (bb_min + bb_max) * 0.5
    radius = max((bb_max - bb_min).length * 0.5, 0.25)
    dist = radius * 3.1

    try:
        # 1. OFF state: Three.js +145 deg -> Blender rotation.y = -145 deg, red LED
        dial_obj.location = orig_loc
        dial_obj.rotation_euler = (0.0, math.radians(-145.0), 0.0)
        bpy.context.view_layer.update()
        cam_data.type = "PERSP"
        review_studio._aim_camera(
            cam_obj,
            center + Vector((-dist * 0.35, -dist * 0.92, dist * 0.22)),
            center,
            top_front_sign=-1.0,
        )
        p_off = str(output_dir / "pose_dial_off.png")
        scene.render.filepath = p_off
        bpy.ops.render.render(write_still=True)
        extra_renders.append(p_off)

        # 2. ON + recoil state: Three.js -45 deg -> Blender rotation.y = +45 deg, recoil +0.0045m, mint-green LED
        dial_obj.location = (orig_loc.x, orig_loc.y + 0.0045, orig_loc.z)
        dial_obj.rotation_euler = (0.0, math.radians(45.0), 0.0)
        if bsdf is not None:
            bsdf.inputs["Base Color"].default_value = review_studio.srgb_hex_to_linear("#021A0D")
            bsdf.inputs["Emission Color"].default_value = review_studio.srgb_hex_to_linear("#00FF98")
        bpy.context.view_layer.update()
        p_on = str(output_dir / "pose_dial_on_recoil.png")
        scene.render.filepath = p_on
        bpy.ops.render.render(write_still=True)
        extra_renders.append(p_on)
    finally:
        dial_obj.location = orig_loc
        dial_obj.rotation_euler = orig_rot
        if bsdf is not None and orig_base is not None and orig_em is not None:
            bsdf.inputs["Base Color"].default_value = orig_base
            bsdf.inputs["Emission Color"].default_value = orig_em
        bpy.context.view_layer.update()

    return extra_renders


def build() -> dict[str, object]:
    _clear_scene()
    col = _get_or_create_collection("RetroSpeaker")

    mat_body = _make_material("Mat_Speaker_Body", "#B8B4AC", roughness=0.62)
    mat_shaded = _make_material("Mat_Speaker_Shaded", "#9E9A92", roughness=0.64)
    mat_bezel_dark = _make_material("Mat_Speaker_BezelDark", "#6B6761", roughness=0.68)
    mat_recess = _make_material("Mat_Speaker_Recess", "#1E1629", roughness=0.75)
    mat_foot = _make_material("Mat_Speaker_Foot", "#3B3834", roughness=0.85)
    mat_led = _make_material(
        "Mat_Speaker_LED",
        "#2B060D",
        roughness=0.20,
        emission_hex="#FF3B5C",
        emission_strength=1.6,
    )

    body_obj = _build_speaker_body(col, mat_body, mat_shaded, mat_bezel_dark, mat_recess, mat_foot)
    dial_obj = _build_speaker_dial(col, mat_body, mat_shaded, mat_recess)
    led_obj = _build_speaker_led(col, mat_led)

    asset_objs = [body_obj, dial_obj, led_obj]

    # Apply rotation/scale cleanly while keeping exact local origins on SpeakerBody, SpeakerDial, SpeakerLED
    bpy.ops.object.select_all(action="DESELECT")
    for obj in asset_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Save deterministic .blend (before _ReviewStudio rig is created)
    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))

    # Export GLB with only the asset objects selected
    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in asset_objs:
        obj.select_set(True)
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

    REVIEW_DIR.mkdir(parents=True, exist_ok=True)
    rendered = review_studio.render_asset_turntable(
        asset_objects=asset_objs,
        output_dir=str(REVIEW_DIR),
        forward_axis="-Y",
        hero_pitch_deg=18.0,
        hero_azimuth_deg=-25.0,
        hero_lighting={
            "sun_energy": 3.2,
            "sun_color_hex": "#FFD6B8",
            "sun_euler_deg": (-50.0, 25.0, -140.0),
            "ambient_strength": 0.45,
            "exposure": 0.0,
        },
        resolution=512,
        samples=32,
        backdrop_hex="#2B243D",
        contact_sheet=True,
    )

    rendered.extend(
        _render_dial_pose_verification(asset_objs, dial_obj, led_obj, mat_led, REVIEW_DIR)
    )

    warnings_list: list[str] = []

    manifest = inspect_glb.write_export_manifest(
        str(EXPORT_PATH),
        str(REVIEW_DIR / "export_manifest.json"),
        extra={
            "asset_id": ASSET_ID,
            "forward_axis_three": "+Z",
            "dial_pivot_three": [
                round(DIAL_PIVOT_BLENDER[0], 4),
                round(DIAL_PIVOT_BLENDER[2], 4),
                round(-DIAL_PIVOT_BLENDER[1], 4),
            ],
            "led_center_three": [
                round(LED_CENTER_BLENDER[0], 4),
                round(LED_CENTER_BLENDER[2], 4),
                round(-LED_CENTER_BLENDER[1], 4),
            ],
            "dial_angles_deg": {"off": 145.0, "on": -45.0},
            "warnings": warnings_list,
        },
    )

    if manifest["total_triangles"] > 1800:
        warnings_list.append(f"total_triangles {manifest['total_triangles']} exceeds hard cap 1800")
    if manifest["glb_bytes"] > 102400:
        warnings_list.append(f"glb_bytes {manifest['glb_bytes']} exceeds 102400")

    return {
        "blend_path": str(BLEND_PATH),
        "export_path": str(EXPORT_PATH),
        "manifest_path": str(REVIEW_DIR / "export_manifest.json"),
        "total_triangles": manifest["total_triangles"],
        "glb_bytes": manifest["glb_bytes"],
        "nodes": manifest["nodes"],
        "bounds_yup": manifest["bounds_yup"],
        "mesh_quality": manifest["mesh_quality"],
        "warnings": manifest["warnings"],
        "render_files": rendered,
    }


if __name__ == "__main__":
    result = build()
    print("BUILD_RESULT:", result)
