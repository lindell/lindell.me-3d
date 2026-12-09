"""Deterministic Blender build script for the Hero asset `retro_workstation`.

Usage:
    Run inside `execute_blender_code_for_cli` or via:
    blender --background --python /home/lindell/DevZone/lindell_me_3d/assets_src/retro_workstation/build.py
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
ASSET_ID = "retro_workstation"
BLEND_PATH = Path(__file__).resolve().parent / f"{ASSET_ID}.blend"
EXPORT_PATH = REPO_ROOT / "public" / "assets" / "models" / f"{ASSET_ID}.glb"
REVIEW_DIR = REPO_ROOT / ".oneshot" / "reviews" / "assets" / ASSET_ID / "rev_step_02" / "iter_1"

SKILL_SCRIPTS = Path("/home/lindell/.gemini/config/skills/oneshot-three/scripts")
if str(SKILL_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SKILL_SCRIPTS))

import inspect_glb  # noqa: E402
import review_studio  # noqa: E402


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
    smooth: bool = False,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for mat in materials:
        mesh.materials.append(mat)

    for poly in mesh.polygons:
        poly.use_smooth = smooth

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def _subdivide_long_edges_on_bm(bm: bmesh.types.BMesh, max_edge_len: float) -> None:
    """Subdivide axis-aligned long edges cleanly via grid cuts so thin bevels never exceed aspect 18."""
    # Only bisect strictly along X, Y, Z planes cleanly to avoid T-junctions
    for axis_idx in (0, 1, 2):
        # Gather span of vertices
        coords = [v.co[axis_idx] for v in bm.verts]
        if not coords:
            continue
        # Repeatedly check if any edge along this axis exceeds max_edge_len
        while True:
            long_axis_edges = []
            for e in bm.edges:
                d = e.verts[1].co - e.verts[0].co
                if d.length > max_edge_len and abs(d[axis_idx]) > 0.85 * d.length:
                    long_axis_edges.append(e)
            if not long_axis_edges:
                break
            # Bisect the entire bmesh at the midpoint of the longest axis-aligned edge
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
    skip_bottom_bevel: bool = False,
    max_strip_len: float = 0.0,
) -> list[bmesh.types.BMFace]:
    """Create a box in `bm` with optional bevel and clean loop subdivisions to prevent sliver triangles."""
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
    faces = []
    for f_idx in face_indices:
        f = local_bm.faces.new([verts[i] for i in f_idx])
        f.material_index = mat_idx
        faces.append(f)

    if bevel_offset > 0.0:
        edges_to_bevel = []
        for f in faces:
            for e in f.edges:
                if e in edges_to_bevel:
                    continue
                if skip_bottom_bevel:
                    v0z, v1z = e.verts[0].co.z, e.verts[1].co.z
                    if abs(v0z - z0) < 1e-6 and abs(v1z - z0) < 1e-6:
                        continue
                edges_to_bevel.append(e)
        if edges_to_bevel:
            res = bmesh.ops.bevel(
                local_bm,
                geom=edges_to_bevel,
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

    # Copy local_bm into target bm
    vert_map = {}
    for v in local_bm.verts:
        vert_map[v] = bm.verts.new(v.co)
    out_faces = []
    for f in local_bm.faces:
        nf = bm.faces.new([vert_map[v] for v in f.verts])
        nf.material_index = f.material_index
        out_faces.append(nf)
    local_bm.free()
    return out_faces


def _build_pedestal_base(
    col: bpy.types.Collection,
    mat_pedestal: bpy.types.Material,
) -> bpy.types.Object:
    """Build single manifold stepped PedestalBase resting flush on Z = 0."""
    bm_a = bmesh.new()
    # Rear upper deck: 1.30m W x 0.70m D x 0.42m H (front step at Y = -0.155 / Three.js Z = +0.155)
    _add_box_to_bm(bm_a, -0.65, 0.65, -0.155, 0.545, 0.0, 0.42, mat_idx=0, bevel_offset=0.0)
    mesh_a = bpy.data.meshes.new("_tmp_ped_a")
    bm_a.to_mesh(mesh_a)
    bm_a.free()
    obj_a = bpy.data.objects.new("_tmp_ped_a", mesh_a)
    col.objects.link(obj_a)

    bm_b = bmesh.new()
    # Front lower keyboard shelf: shallower 0.085m drop (Z = 0.335), tighter front overhang (Y = -0.455)
    _add_box_to_bm(bm_b, -0.59, 0.59, -0.455, -0.140, 0.0, 0.335, mat_idx=0, bevel_offset=0.0)
    mesh_b = bpy.data.meshes.new("_tmp_ped_b")
    bm_b.to_mesh(mesh_b)
    bm_b.free()
    obj_b = bpy.data.objects.new("_tmp_ped_b", mesh_b)
    col.objects.link(obj_b)

    bool_mod = obj_a.modifiers.new("Union", type="BOOLEAN")
    bool_mod.operation = "UNION"
    bool_mod.solver = "EXACT"
    bool_mod.object = obj_b

    bpy.context.view_layer.objects.active = obj_a
    bpy.ops.object.modifier_apply(modifier="Union")

    bpy.data.objects.remove(obj_b, do_unlink=True)
    bpy.data.meshes.remove(mesh_b)

    bm = bmesh.new()
    bm.from_mesh(obj_a.data)
    bpy.data.objects.remove(obj_a, do_unlink=True)
    bpy.data.meshes.remove(mesh_a)

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    edges_to_bevel = []
    for e in bm.edges:
        v0z, v1z = e.verts[0].co.z, e.verts[1].co.z
        if abs(v0z) < 1e-5 and abs(v1z) < 1e-5:
            continue
        if len(e.link_faces) == 2:
            ang = e.calc_face_angle(0.0)
            if ang > math.radians(20.0):
                edges_to_bevel.append(e)

    bmesh.ops.bevel(
        bm,
        geom=edges_to_bevel,
        offset=0.008,
        offset_type="OFFSET",
        segments=1,
        profile=0.5,
        affect="EDGES",
        clamp_overlap=True,
    )
    # Subdivide long chamfer strips cleanly so aspect ratio stays <= 15
    _subdivide_long_edges_on_bm(bm, max_edge_len=0.145)
    for f in bm.faces:
        f.material_index = 0

    return _create_mesh_object("PedestalBase", bm, col, [mat_pedestal], smooth=False)


def _build_crt_monitor_body(
    col: bpy.types.Collection,
    mat_body: bpy.types.Material,
    mat_shaded: bpy.types.Material,
    mat_bezel_dark: bpy.types.Material,
    mat_recess: bpy.types.Material,
    mat_metal: bpy.types.Material,
) -> bpy.types.Object:
    """Build chunky 1980s CRT_MonitorBody (~0.84m W x 0.76m H) with floppy slot, recessed 4:3 bezel, rear tube & IEC socket."""
    bm = bmesh.new()

    # 1. Unified Desktop Base + Swivel Neck (Z = 0.420 to 0.542; no full-width dark horizontal gap)
    _build_desktop_unit_with_floppy(bm, mat_body_idx=0, mat_shaded_idx=1, mat_dark_idx=2, mat_recess_idx=3)
    # Inset swivel/neck collar supporting CRT cabinet (subtle shadow line under monitor head)
    _add_box_to_bm(
        bm, -0.30, 0.30, -0.055, 0.38, 0.520, 0.544,
        mat_idx=1, bevel_offset=0.0, max_strip_len=0.24,
    )

    # 2. Front CRT Monitor Cabinet (0.84m W x 0.64m H, Z = 0.540..1.180) with 4:3 Recessed Inner Screen Bezel
    _build_crt_front_cabinet(bm, mat_body_idx=0, mat_shaded_idx=1, mat_bezel_dark_idx=2)

    # 3. Tapered Rear CRT Tube Housing + Top Louvers + IEC 3-prong Power Inlet
    _build_crt_rear_housing(bm, mat_body_idx=0, mat_shaded_idx=1, mat_bezel_dark_idx=2, mat_recess_idx=3, mat_metal_idx=4)

    return _create_mesh_object(
        "CRT_MonitorBody",
        bm,
        col,
        [mat_body, mat_shaded, mat_bezel_dark, mat_recess, mat_metal],
        smooth=False,
    )


def _build_desktop_unit_with_floppy(
    bm: bmesh.types.BMesh,
    mat_body_idx: int,
    mat_shaded_idx: int,
    mat_dark_idx: int,
    mat_recess_idx: int,
) -> None:
    """Build unified desktop base (0.72m W x 0.52m D x 0.102m H, flush on Z=0.420) with 3.5-inch floppy slot."""
    _add_box_to_bm(
        bm, -0.36, 0.36, -0.085, 0.435, 0.420, 0.522,
        mat_idx=mat_body_idx, bevel_offset=0.005, skip_bottom_bevel=True, max_strip_len=0.12,
    )

    fx0, fx1 = 0.105, 0.295
    fz0, fz1 = 0.456, 0.490
    fy_in = -0.077
    fy_out = -0.088

    sx0, sx1 = 0.125, 0.268
    sz0, sz1 = 0.470, 0.480
    slot_depth_y = -0.079

    v_out = [
        bm.verts.new((fx0, fy_out, fz0)),
        bm.verts.new((fx1, fy_out, fz0)),
        bm.verts.new((fx1, fy_out, fz1)),
        bm.verts.new((fx0, fy_out, fz1)),
    ]
    v_back = [
        bm.verts.new((fx0, fy_in, fz0)),
        bm.verts.new((fx1, fy_in, fz0)),
        bm.verts.new((fx1, fy_in, fz1)),
        bm.verts.new((fx0, fy_in, fz1)),
    ]
    v_slot_f = [
        bm.verts.new((sx0, fy_out, sz0)),
        bm.verts.new((sx1, fy_out, sz0)),
        bm.verts.new((sx1, fy_out, sz1)),
        bm.verts.new((sx0, fy_out, sz1)),
    ]
    v_slot_b = [
        bm.verts.new((sx0, slot_depth_y, sz0)),
        bm.verts.new((sx1, slot_depth_y, sz0)),
        bm.verts.new((sx1, slot_depth_y, sz1)),
        bm.verts.new((sx0, slot_depth_y, sz1)),
    ]

    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new([v_out[i], v_out[j], v_back[j], v_back[i]]).material_index = mat_shaded_idx
        bm.faces.new([v_out[i], v_slot_f[i], v_slot_f[j], v_out[j]]).material_index = mat_shaded_idx
        bm.faces.new([v_slot_f[i], v_slot_b[i], v_slot_b[j], v_slot_f[j]]).material_index = mat_dark_idx

    bm.faces.new([v_back[3], v_back[2], v_back[1], v_back[0]]).material_index = mat_shaded_idx
    bm.faces.new([v_slot_b[0], v_slot_b[1], v_slot_b[2], v_slot_b[3]]).material_index = mat_recess_idx

    # Tiny eject button notch below-right of floppy slot
    _add_box_to_bm(bm, 0.270, 0.288, -0.090, -0.083, 0.460, 0.470, mat_idx=mat_dark_idx)


def _make_subdivided_rect_ring(
    bm: bmesh.types.BMesh,
    x0: float,
    x1: float,
    z0: float,
    z1: float,
    y: float,
    nx: int = 5,
    nz: int = 5,
) -> list[bmesh.types.BMVert]:
    """Build a perimeter vertex loop with `nx` horizontal and `nz` vertical subdivisions."""
    pts: list[tuple[float, float, float]] = []
    # Bottom edge (left -> right)
    for i in range(nx):
        t = i / nx
        pts.append((x0 + (x1 - x0) * t, y, z0))
    # Right edge (bottom -> top)
    for i in range(nz):
        t = i / nz
        pts.append((x1, y, z0 + (z1 - z0) * t))
    # Top edge (right -> left)
    for i in range(nx):
        t = i / nx
        pts.append((x1 - (x1 - x0) * t, y, z1))
    # Left edge (top -> bottom)
    for i in range(nz):
        t = i / nz
        pts.append((x0, y, z1 - (z1 - z0) * t))
    return [bm.verts.new(p) for p in pts]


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


def _build_crt_front_cabinet(
    bm: bmesh.types.BMesh,
    mat_body_idx: int,
    mat_shaded_idx: int,
    mat_bezel_dark_idx: int,
) -> None:
    """Build boxy 4:3 front CRT cabinet (0.84m W x 0.64m H) with subdivided chamfer rings & 2-tier 0.045m recessed bezel."""
    ox0, ox1 = -0.420, 0.420
    oz0, oz1 = 0.540, 1.180
    oy_front = -0.130
    oy_back = 0.110
    ch = 0.008

    # Using 5x5 subdivided rings prevents sliver bevel/gasket triangles (aspect stays < 14)
    r_back_ch = _make_subdivided_rect_ring(bm, ox0 + ch, ox1 - ch, oz0 + ch, oz1 - ch, oy_back)
    r_back = _make_subdivided_rect_ring(bm, ox0, ox1, oz0, oz1, oy_back - ch)
    r_front_side = _make_subdivided_rect_ring(bm, ox0, ox1, oz0, oz1, oy_front + ch)
    r_front_ch = _make_subdivided_rect_ring(bm, ox0 + ch, ox1 - ch, oz0 + ch, oz1 - ch, oy_front)
    r_ap_outer = _make_subdivided_rect_ring(bm, -0.352, 0.352, 0.614, 1.132, oy_front)
    r_bez_mid = _make_subdivided_rect_ring(bm, -0.318, 0.318, 0.642, 1.106, oy_front + 0.032)
    r_bez_in = _make_subdivided_rect_ring(bm, -0.310, 0.310, 0.650, 1.100, oy_front + 0.045)
    r_screen_back = _make_subdivided_rect_ring(bm, -0.310, 0.310, 0.650, 1.100, oy_front + 0.056)

    _bridge_loops(bm, r_back_ch, r_back, mat_body_idx)
    _bridge_loops(bm, r_back, r_front_side, mat_body_idx)
    _bridge_loops(bm, r_front_side, r_front_ch, mat_body_idx)
    _bridge_loops(bm, r_front_ch, r_ap_outer, mat_body_idx)
    _bridge_loops(bm, r_ap_outer, r_bez_mid, mat_shaded_idx)
    _bridge_loops(bm, r_bez_mid, r_bez_in, mat_bezel_dark_idx)
    _bridge_loops(bm, r_bez_in, r_screen_back, mat_bezel_dark_idx)

    # Cap back wall & screen backing wall (triangle fan / ngon from subdivided ring)
    f_back_cap = bm.faces.new(list(reversed(r_back_ch)))
    f_back_cap.material_index = mat_body_idx
    f_scr_cap = bm.faces.new(r_screen_back)
    f_scr_cap.material_index = mat_bezel_dark_idx


def _build_crt_rear_housing(
    bm: bmesh.types.BMesh,
    mat_body_idx: int,
    mat_shaded_idx: int,
    mat_bezel_dark_idx: int,
    mat_recess_idx: int,
    mat_metal_idx: int,
) -> None:
    """Build tapered rear CRT tube housing with parallel top-rear louvers and lower IEC power socket."""
    y0, x0, z0_bot, z0_top = 0.095, 0.385, 0.575, 1.150
    y1, x1, z1_bot, z1_top = 0.340, 0.305, 0.640, 0.990
    y2, x2, z2_bot, z2_top = 0.440, 0.285, 0.665, 0.960

    s1 = [
        bm.verts.new((-x1, y1, z1_bot)),
        bm.verts.new((x1, y1, z1_bot)),
        bm.verts.new((x1, y1, z1_top)),
        bm.verts.new((-x1, y1, z1_top)),
    ]
    s2 = [
        bm.verts.new((-x2, y2, z2_bot)),
        bm.verts.new((x2, y2, z2_bot)),
        bm.verts.new((x2, y2, z2_top)),
        bm.verts.new((-x2, y2, z2_top)),
    ]
    for i in (0, 1, 3):  # bottom, right, left; top bridged with louver row
        j = (i + 1) % 4
        bm.faces.new([s1[i], s1[j], s2[j], s2[i]]).material_index = mat_body_idx
    bm.faces.new([s2[0], s2[1], s2[2], s2[3]]).material_index = mat_body_idx

    s0 = [
        bm.verts.new((-x0, y0, z0_bot)),
        bm.verts.new((x0, y0, z0_bot)),
        bm.verts.new((x0, y0, z0_top)),
        bm.verts.new((-x0, y0, z0_top)),
    ]
    for i in (0, 1, 3):
        j = (i + 1) % 4
        bm.faces.new([s0[i], s0[j], s1[j], s1[i]]).material_index = mat_body_idx

    # Top sloped face with 13 parallel louver slots + midpoint row (eliminates louver slivers!)
    num_slots = 13
    slot_w = 0.011
    rib_w = 0.023
    pitch = slot_w + rib_w
    total_louver_w = num_slots * slot_w + (num_slots - 1) * rib_w
    lx_start = -total_louver_w * 0.5

    def top_pt(x_val: float, t: float, depth_drop: float = 0.0, use_abs_x: bool = True) -> Vector:
        yy = y0 + (y1 - y0) * t
        zz = z0_top + (z1_top - z0_top) * t - depth_drop
        if use_abs_x:
            xx = x_val
        else:
            half_w = x0 + (x1 - x0) * t
            xx = x_val * half_w
        return Vector((xx, yy, zz))

    t_a = (0.140 - y0) / (y1 - y0)
    t_b = (0.318 - y0) / (y1 - y0)
    t_mid = 0.5 * (t_a + t_b)
    slot_drop = 0.012

    xs_inner: list[float] = []
    for k in range(num_slots):
        sx0 = lx_start + k * pitch
        xs_inner.extend([sx0, sx0 + slot_w])

    v_t0_row = [s0[3]] + [bm.verts.new(top_pt(x, 0.0)) for x in xs_inner] + [s0[2]]
    v_t1_row = [s1[3]] + [bm.verts.new(top_pt(x, 1.0)) for x in xs_inner] + [s1[2]]
    va_row = [bm.verts.new(top_pt(-1.0, t_a, use_abs_x=False))] + [bm.verts.new(top_pt(x, t_a)) for x in xs_inner] + [bm.verts.new(top_pt(1.0, t_a, use_abs_x=False))]
    vm_row = [bm.verts.new(top_pt(-1.0, t_mid, use_abs_x=False))] + [bm.verts.new(top_pt(x, t_mid)) for x in xs_inner] + [bm.verts.new(top_pt(1.0, t_mid, use_abs_x=False))]
    vb_row = [bm.verts.new(top_pt(-1.0, t_b, use_abs_x=False))] + [bm.verts.new(top_pt(x, t_b)) for x in xs_inner] + [bm.verts.new(top_pt(1.0, t_b, use_abs_x=False))]

    # Watertight caps at s0 and s1->s2 top
    bm.faces.new([s0[0], s0[1]] + list(reversed(v_t0_row))).material_index = mat_body_idx
    bm.faces.new(v_t1_row + [s2[2], s2[3]]).material_index = mat_body_idx

    for i in range(len(v_t0_row) - 1):
        bm.faces.new([v_t0_row[i], v_t0_row[i + 1], va_row[i + 1], va_row[i]]).material_index = mat_body_idx
        bm.faces.new([vb_row[i], vb_row[i + 1], v_t1_row[i + 1], v_t1_row[i]]).material_index = mat_body_idx

    for i in range(len(va_row) - 1):
        if i % 2 == 0:
            bm.faces.new([va_row[i], va_row[i + 1], vm_row[i + 1], vm_row[i]]).material_index = mat_body_idx
            bm.faces.new([vm_row[i], vm_row[i + 1], vb_row[i + 1], vb_row[i]]).material_index = mat_body_idx
        else:
            x_l, x_r = xs_inner[i - 1], xs_inner[i]
            va_l_in = bm.verts.new(top_pt(x_l, t_a, depth_drop=slot_drop))
            va_r_in = bm.verts.new(top_pt(x_r, t_a, depth_drop=slot_drop))
            vm_l_in = bm.verts.new(top_pt(x_l, t_mid, depth_drop=slot_drop))
            vm_r_in = bm.verts.new(top_pt(x_r, t_mid, depth_drop=slot_drop))
            vb_l_in = bm.verts.new(top_pt(x_l, t_b, depth_drop=slot_drop))
            vb_r_in = bm.verts.new(top_pt(x_r, t_b, depth_drop=slot_drop))

            bm.faces.new([va_l_in, va_r_in, vm_r_in, vm_l_in]).material_index = mat_recess_idx
            bm.faces.new([vm_l_in, vm_r_in, vb_r_in, vb_l_in]).material_index = mat_recess_idx
            bm.faces.new([va_row[i], vm_row[i], vm_l_in, va_l_in]).material_index = mat_bezel_dark_idx
            bm.faces.new([vm_row[i], vb_row[i], vb_l_in, vm_l_in]).material_index = mat_bezel_dark_idx
            bm.faces.new([va_r_in, vm_r_in, vm_row[i + 1], va_row[i + 1]]).material_index = mat_bezel_dark_idx
            bm.faces.new([vm_r_in, vb_r_in, vb_row[i + 1], vm_row[i + 1]]).material_index = mat_bezel_dark_idx
            bm.faces.new([va_row[i], va_l_in, va_r_in, va_row[i + 1]]).material_index = mat_bezel_dark_idx
            bm.faces.new([vb_row[i + 1], vb_r_in, vb_l_in, vb_row[i]]).material_index = mat_bezel_dark_idx

    # Lower Rear Panel Box + IEC 3-Prong Power Inlet
    _add_box_to_bm(bm, 0.035, 0.165, 0.260, 0.360, 0.578, 0.652, mat_idx=mat_shaded_idx, bevel_offset=0.002)
    ix0, ix1 = 0.055, 0.145
    iz0, iz1 = 0.592, 0.637
    iy_f, iy_b = 0.362, 0.347
    v_f = [
        bm.verts.new((ix0, iy_f, iz0)),
        bm.verts.new((ix1, iy_f, iz0)),
        bm.verts.new((ix1, iy_f, iz1)),
        bm.verts.new((ix0, iy_f, iz1)),
    ]
    v_b = [
        bm.verts.new((ix0 + 0.008, iy_b, iz0 + 0.006)),
        bm.verts.new((ix1 - 0.008, iy_b, iz0 + 0.006)),
        bm.verts.new((ix1 - 0.008, iy_b, iz1 - 0.006)),
        bm.verts.new((ix0 + 0.008, iy_b, iz1 - 0.006)),
    ]
    v_lip = [
        bm.verts.new((ix0 - 0.008, iy_f, iz0 - 0.006)),
        bm.verts.new((ix1 + 0.008, iy_f, iz0 - 0.006)),
        bm.verts.new((ix1 + 0.008, iy_f, iz1 + 0.006)),
        bm.verts.new((ix0 - 0.008, iy_f, iz1 + 0.006)),
    ]
    v_lip_anc = [
        bm.verts.new((ix0 - 0.008, 0.350, iz0 - 0.006)),
        bm.verts.new((ix1 + 0.008, 0.350, iz0 - 0.006)),
        bm.verts.new((ix1 + 0.008, 0.350, iz1 + 0.006)),
        bm.verts.new((ix0 - 0.008, 0.350, iz1 + 0.006)),
    ]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new([v_lip_anc[i], v_lip_anc[j], v_lip[j], v_lip[i]]).material_index = mat_bezel_dark_idx
        bm.faces.new([v_lip[i], v_lip[j], v_f[j], v_f[i]]).material_index = mat_bezel_dark_idx
        bm.faces.new([v_f[i], v_f[j], v_b[j], v_b[i]]).material_index = mat_recess_idx
    bm.faces.new([v_b[0], v_b[1], v_b[2], v_b[3]]).material_index = mat_recess_idx
    bm.faces.new([v_lip_anc[3], v_lip_anc[2], v_lip_anc[1], v_lip_anc[0]]).material_index = mat_bezel_dark_idx

    for px, pz in ((0.080, 0.607), (0.120, 0.607), (0.100, 0.622)):
        _add_box_to_bm(bm, px - 0.003, px + 0.003, 0.345, 0.359, pz - 0.005, pz + 0.005, mat_idx=mat_metal_idx)


def _build_screen_surface(
    col: bpy.types.Collection,
    mat_screen: bpy.types.Material,
) -> bpy.types.Object:
    """Build ScreenSurface (0.62m W x 0.45m H, ~4:3) facing -Y (Three.js +Z) with exact upright [0..1] planar UVs."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    nx, nz = 16, 12
    x_min, x_max = -0.310, 0.310
    z_min, z_max = 0.650, 1.100
    y_edge = -0.085
    bulge = 0.038

    grid: list[list[bmesh.types.BMVert]] = []
    for iz in range(nz + 1):
        v = iz / nz
        z = z_min + (z_max - z_min) * v
        v_norm = 2.0 * v - 1.0
        row: list[bmesh.types.BMVert] = []
        for ix in range(nx + 1):
            u = ix / nx
            x = x_min + (x_max - x_min) * u
            u_norm = 2.0 * u - 1.0
            y = y_edge - bulge * (1.0 - u_norm * u_norm) * (1.0 - v_norm * v_norm)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iz in range(nz):
        for ix in range(nx):
            v00 = grid[iz][ix]
            v10 = grid[iz][ix + 1]
            v11 = grid[iz + 1][ix + 1]
            v01 = grid[iz + 1][ix]
            f = bm.faces.new([v00, v10, v11, v01])
            f.material_index = 0
            uvs = [
                (ix / nx, iz / nz),
                ((ix + 1) / nx, iz / nz),
                ((ix + 1) / nx, (iz + 1) / nz),
                (ix / nx, (iz + 1) / nz),
            ]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    mesh = bpy.data.meshes.new("ScreenSurface")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_screen)
    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new("ScreenSurface", mesh)
    col.objects.link(obj)
    return obj


def _verify_screen_surface_uvs(screen_obj: bpy.types.Object) -> None:
    """Assert ScreenSurface faces -Y and has exact upright [0..1] planar UVs."""
    mesh = screen_obj.data
    uv_layer = mesh.uv_layers.active
    assert uv_layer is not None, "ScreenSurface missing UVMap!"

    u_vals: list[float] = []
    v_vals: list[float] = []
    for poly in mesh.polygons:
        assert poly.normal.y < -0.9, f"ScreenSurface face normal not facing -Y: {poly.normal}"
        for loop_idx in poly.loop_indices:
            vert = mesh.vertices[mesh.loops[loop_idx].vertex_index]
            uv = uv_layer.data[loop_idx].uv
            u_vals.append(uv.x)
            v_vals.append(uv.y)
            expected_u = (vert.co.x - (-0.310)) / 0.620
            expected_v = (vert.co.z - 0.650) / 0.450
            assert abs(uv.x - expected_u) < 1e-4, f"UV.x mismatch at {vert.co}: {uv.x} != {expected_u}"
            assert abs(uv.y - expected_v) < 1e-4, f"UV.y mismatch at {vert.co}: {uv.y} != {expected_v}"

    assert abs(min(u_vals) - 0.0) < 1e-5 and abs(max(u_vals) - 1.0) < 1e-5, f"U range invalid: {min(u_vals)}..{max(u_vals)}"
    assert abs(min(v_vals) - 0.0) < 1e-5 and abs(max(v_vals) - 1.0) < 1e-5, f"V range invalid: {min(v_vals)}..{max(v_vals)}"


def _build_power_led(
    col: bpy.types.Collection,
    mat_led: bpy.types.Material,
) -> bpy.types.Object:
    """Build enlarged (~0.020m diameter) emissive mint-cyan PowerLED inset into lower-right CRT bezel."""
    bm = bmesh.new()
    cx, cz = 0.340, 0.577
    r = 0.0102
    y_back, y_front = -0.125, -0.1335
    sides = 8

    ring_b = []
    ring_f = []
    for i in range(sides):
        ang = (2.0 * math.pi * i) / sides + math.pi / sides
        dx = r * math.cos(ang)
        dz = r * math.sin(ang)
        ring_b.append(bm.verts.new((cx + dx, y_back, cz + dz)))
        ring_f.append(bm.verts.new((cx + dx * 0.90, y_front, cz + dz * 0.90)))

    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new([ring_b[i], ring_b[j], ring_f[j], ring_f[i]]).material_index = 0
    bm.faces.new(ring_f).material_index = 0
    bm.faces.new(list(reversed(ring_b))).material_index = 0

    return _create_mesh_object("PowerLED", bm, col, [mat_led], smooth=False)


def _add_keycap_to_bm(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    w: float,
    d: float,
    mat_idx: int,
    y_front: float = -0.470,
    y_back: float = -0.240,
    z_deck_front: float = 0.281,
    z_deck_back: float = 0.305,
    key_h: float = 0.011,
) -> None:
    """Add a closed tapered low-poly keycap following the 6-degree tilted keyboard deck."""
    slope = (z_deck_back - z_deck_front) / (y_back - y_front)
    tilt_angle = math.atan(slope)
    cos_a, sin_a = math.cos(tilt_angle), math.sin(tilt_angle)

    def deck_z(y: float) -> float:
        return z_deck_front + slope * (y - y_front)

    bot_drop = -0.002
    hw, hd = w * 0.5, d * 0.5
    top_hw, top_hd = hw * 0.78, hd * 0.76

    z_base = deck_z(cy)
    local_pts = [
        (-hw, -hd, bot_drop),
        (hw, -hd, bot_drop),
        (hw, hd, bot_drop),
        (-hw, hd, bot_drop),
        (-top_hw, -top_hd, key_h),
        (top_hw, -top_hd, key_h),
        (top_hw, top_hd, key_h),
        (-top_hw, top_hd, key_h),
    ]
    verts = []
    for lx, ly, lz in local_pts:
        wy = cy + ly * cos_a - lz * sin_a
        wz = z_base + ly * sin_a + lz * cos_a
        verts.append(bm.verts.new((cx + lx, wy, wz)))

    for f_idx in (
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (2, 3, 7, 6),
        (0, 4, 7, 3),
        (1, 2, 6, 5),
    ):
        bm.faces.new([verts[i] for i in f_idx]).material_index = mat_idx


def _build_mechanical_keyboard(
    col: bpy.types.Collection,
    mat_body: bpy.types.Material,
    mat_key_light: bpy.types.Material,
    mat_key_mod: bpy.types.Material,
    mat_led_lit: bpy.types.Material,
    mat_led_off: bpy.types.Material,
) -> bpy.types.Object:
    """Build tilted beige MechanicalKeyboard resting flush on Z=0.335 shelf (Three.js Z=0.170..0.395)."""
    bm = bmesh.new()

    x0, x1 = -0.320, 0.320
    y0, y1 = -0.395, -0.170
    z_base = 0.335
    z_top_f = 0.359
    z_top_b = 0.383
    z_deck_f = 0.356
    z_deck_b = 0.380

    coords = [
        (x0, y0, z_base),
        (x1, y0, z_base),
        (x1, y1, z_base),
        (x0, y1, z_base),
        (x0 + 0.003, y0 + 0.003, z_top_f),
        (x1 - 0.003, y0 + 0.003, z_top_f),
        (x1 - 0.003, y1 - 0.003, z_top_b),
        (x0 + 0.003, y1 - 0.003, z_top_b),
    ]
    cverts = [bm.verts.new(c) for c in coords]
    cfaces = []
    for f_idx in (
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (2, 3, 7, 6),
        (0, 4, 7, 3),
        (1, 2, 6, 5),
    ):
        f = bm.faces.new([cverts[i] for i in f_idx])
        f.material_index = 0
        cfaces.append(f)

    top_edges = [
        e for f in cfaces for e in f.edges
        if not (abs(e.verts[0].co.z - z_base) < 1e-5 and abs(e.verts[1].co.z - z_base) < 1e-5)
    ]
    res = bmesh.ops.bevel(bm, geom=list(set(top_edges)), offset=0.006, segments=1, affect="EDGES", clamp_overlap=True)
    for f in res.get("faces", []):
        f.material_index = 0
    _subdivide_long_edges_on_bm(bm, max_edge_len=0.095)
    for f in bm.faces:
        f.material_index = 0

    u = 0.0253
    gap = 0.0026
    row_h = 0.019
    main_x0 = -0.296

    def add_key(cx: float, cy: float, w: float, d: float, mat_idx: int, key_h: float = 0.011) -> None:
        _add_keycap_to_bm(
            bm, cx, cy, w, d, mat_idx,
            y_front=y0, y_back=y1, z_deck_front=z_deck_f, z_deck_back=z_deck_b, key_h=key_h,
        )

    def add_row(x_start: float, cy: float, specs: list[tuple[float, int]]) -> None:
        cur_x = x_start
        for units, mat_idx in specs:
            kw = units * u - gap
            if mat_idx >= 0:
                add_key(cur_x + (units * u) * 0.5, cy, kw, row_h, mat_idx)
            cur_x += units * u

    add_row(
        main_x0,
        -0.200,
        [
            (1.0, 2),
            (0.65, -1),
            (1.0, 1), (1.0, 1), (1.0, 1), (1.0, 1),
            (0.45, -1),
            (1.0, 2), (1.0, 2), (1.0, 2), (1.0, 2),
            (0.45, -1),
            (1.0, 1), (1.0, 1), (1.0, 1), (1.0, 1),
        ],
    )
    add_row(main_x0, -0.236, [(1.0, 2)] + [(1.0, 1)] * 12 + [(2.0, 2)])
    add_row(main_x0, -0.260, [(1.5, 2)] + [(1.0, 1)] * 12 + [(1.5, 2)])
    add_row(main_x0, -0.284, [(1.75, 2)] + [(1.0, 1)] * 11 + [(2.25, 2)])
    add_row(main_x0, -0.308, [(2.25, 2)] + [(1.0, 1)] * 10 + [(2.75, 2)])
    add_row(
        main_x0,
        -0.332,
        [(1.5, 2), (1.25, 2), (1.25, 2), (6.25, 1), (1.25, 2), (1.25, 2), (2.25, 2)],
    )

    nav_x0 = 0.098
    add_row(nav_x0, -0.236, [(1.0, 2), (1.0, 2), (1.0, 2)])
    add_row(nav_x0, -0.260, [(1.0, 2), (1.0, 2), (1.0, 2)])
    add_row(nav_x0, -0.308, [(1.0, -1), (1.0, 2), (1.0, -1)])
    add_row(nav_x0, -0.332, [(1.0, 2), (1.0, 2), (1.0, 2)])

    num_x0 = 0.194
    add_row(num_x0, -0.236, [(1.0, 2), (1.0, 2), (1.0, 2), (1.0, 2)])
    add_row(num_x0, -0.260, [(1.0, 1), (1.0, 1), (1.0, 1), (1.0, 2)])
    add_row(num_x0, -0.284, [(1.0, 1), (1.0, 1), (1.0, 1), (1.0, 2)])
    add_row(num_x0, -0.308, [(1.0, 1), (1.0, 1), (1.0, 1), (1.0, 2)])
    add_row(num_x0, -0.332, [(2.0, 1), (1.0, 1), (1.0, 2)])

    # 3 tiny status LED rectangles in top-right corner above numpad
    add_key(0.245, -0.200, 0.088, 0.015, mat_idx=4, key_h=0.003)
    for idx, lx in enumerate((0.220, 0.245, 0.270)):
        add_key(lx, -0.200, 0.013, 0.006, mat_idx=(3 if idx == 0 else 4), key_h=0.0048)

    return _create_mesh_object(
        "MechanicalKeyboard",
        bm,
        col,
        [mat_body, mat_key_light, mat_key_mod, mat_led_lit, mat_led_off],
        smooth=False,
    )


def _catmull_rom(p0: Vector, p1: Vector, p2: Vector, p3: Vector, t: float) -> Vector:
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def _sample_spline(ctrl_pts: list[Vector], samples_per_seg: int) -> list[Vector]:
    pts: list[Vector] = []
    n = len(ctrl_pts)
    padded = [ctrl_pts[0]] + ctrl_pts + [ctrl_pts[-1]]
    for i in range(n - 1):
        p0, p1, p2, p3 = padded[i], padded[i + 1], padded[i + 2], padded[i + 3]
        for s in range(samples_per_seg):
            pts.append(_catmull_rom(p0, p1, p2, p3, s / samples_per_seg))
    pts.append(ctrl_pts[-1])
    return pts


def _build_keyboard_cable(
    col: bpy.types.Collection,
    mat_cable: bpy.types.Material,
) -> bpy.types.Object:
    """Build coiled KeyboardCable exiting desktop unit left side, coiling horizontally across upper deck, and dropping smoothly to keyboard."""
    tube_r = 0.0044
    coil_r = 0.0110
    coil_z = 0.420 + coil_r + tube_r
    coil_y = -0.118
    coil_x_start = -0.340
    coil_x_end = -0.185

    # Exit left side of desktop unit (-0.360), wrap smoothly onto upper deck in front of desktop base
    lead_in_ctrl = [
        Vector((-0.340, -0.020, 0.464)),  # embedded inside desktop unit left side
        Vector((-0.378, -0.036, 0.456)),  # clean side exit
        Vector((-0.378, -0.092, 0.432)),  # curve forward around front-left corner onto deck
        Vector((coil_x_start, coil_y, coil_z - coil_r)),
    ]
    pts = _sample_spline(lead_in_ctrl, samples_per_seg=3)

    turns = 9
    segs_per_turn = 6
    total_coil_steps = turns * segs_per_turn
    for step in range(1, total_coil_steps + 1):
        t = step / total_coil_steps
        ang = -math.pi * 0.5 + 2.0 * math.pi * turns * t
        x = coil_x_start + (coil_x_end - coil_x_start) * t
        y = coil_y + coil_r * math.cos(ang)
        z = coil_z + coil_r * math.sin(ang)
        pts.append(Vector((x, y, z)))

    end_pt = pts[-1]
    # Smoothly glide forward across upper deck, clear the 0.085m step edge (Y=-0.155), and enter keyboard rear (Y=-0.170)
    lead_out_ctrl = [
        end_pt,
        Vector((-0.172, -0.132, 0.4245)),
        Vector((-0.170, -0.158, 0.420)),
        Vector((-0.175, -0.168, 0.392)),
        Vector((-0.182, -0.186, 0.362)),  # embedded inside keyboard rear-left
    ]
    pts.extend(_sample_spline(lead_out_ctrl, samples_per_seg=3)[1:])

    bm = bmesh.new()
    sides = 5
    rings: list[list[bmesh.types.BMVert]] = []

    tangents: list[Vector] = []
    for i in range(len(pts)):
        if i == 0:
            tvec = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tvec = (pts[-1] - pts[-2]).normalized()
        else:
            tvec = (pts[i + 1] - pts[i - 1]).normalized()
        tangents.append(tvec)

    t0 = tangents[0]
    ref = Vector((0.0, 0.0, 1.0)) if abs(t0.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    n_vec = t0.cross(ref).normalized()

    for i, p in enumerate(pts):
        if i > 0:
            rot_q = tangents[i - 1].rotation_difference(tangents[i])
            n_vec = (rot_q @ n_vec).normalized()
        b_vec = tangents[i].cross(n_vec).normalized()
        ring = []
        for s in range(sides):
            ang = 2.0 * math.pi * s / sides
            pos = p + (n_vec * math.cos(ang) + b_vec * math.sin(ang)) * tube_r
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(sides):
            ns = (s + 1) % sides
            bm.faces.new([r0[s], r0[ns], r1[ns], r1[s]]).material_index = 0

    bm.faces.new(list(reversed(rings[0]))).material_index = 0
    bm.faces.new(rings[-1]).material_index = 0

    return _create_mesh_object("KeyboardCable", bm, col, [mat_cable], smooth=False)


def build() -> dict[str, object]:
    _clear_scene()
    col = _get_or_create_collection("RetroWorkstation")

    mat_pedestal = _make_material("Mat_Pedestal", "#8B6CE0", roughness=0.78)
    mat_crt_body = _make_material("Mat_CRT_Body", "#B8B4AC", roughness=0.62)
    mat_crt_shaded = _make_material("Mat_CRT_Shaded", "#9E9A92", roughness=0.64)
    mat_bezel_dark = _make_material("Mat_CRT_BezelDark", "#5E5B56", roughness=0.68)
    mat_recess = _make_material("Mat_DarkRecess", "#1E1629", roughness=0.75)
    mat_metal = _make_material("Mat_MetalPin", "#B8B4AC", roughness=0.35, metallic=0.8)
    mat_screen = _make_material("Mat_ScreenGlass", "#0D0618", roughness=0.22)
    mat_led = _make_material(
        "Mat_PowerLED",
        "#6CFFCC",
        roughness=0.20,
        emission_hex="#6CFFCC",
        emission_strength=2.5,
    )
    mat_kb_body = _make_material("Mat_KeyboardBody", "#D6D0C4", roughness=0.65)
    mat_kb_light = _make_material("Mat_KeycapLight", "#E0DBD0", roughness=0.65)
    mat_kb_mod = _make_material("Mat_KeycapMod", "#8E8A82", roughness=0.65)
    mat_led_off = _make_material("Mat_KeyboardLED_Off", "#5E5B56", roughness=0.45)
    mat_cable = _make_material("Mat_KeyboardCable", "#B8B4AC", roughness=0.62)

    pedestal = _build_pedestal_base(col, mat_pedestal)
    monitor = _build_crt_monitor_body(col, mat_crt_body, mat_crt_shaded, mat_bezel_dark, mat_recess, mat_metal)
    screen = _build_screen_surface(col, mat_screen)
    power_led = _build_power_led(col, mat_led)
    keyboard = _build_mechanical_keyboard(col, mat_kb_body, mat_kb_light, mat_kb_mod, mat_led, mat_led_off)
    cable = _build_keyboard_cable(col, mat_cable)

    _verify_screen_surface_uvs(screen)

    asset_objs = [pedestal, monitor, screen, power_led, keyboard, cable]

    bpy.ops.object.select_all(action="DESELECT")
    for obj in asset_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pedestal
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))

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
        hero_pitch_deg=15.0,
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

    warnings_list: list[str] = []
    crt_verts_world = [monitor.matrix_world @ v.co for v in monitor.data.vertices]
    crt_xs = [v.x for v in crt_verts_world]
    crt_ys = [v.y for v in crt_verts_world]
    crt_zs = [v.z for v in crt_verts_world]
    crt_bounds_three = {
        "min": [round(min(crt_xs), 4), round(min(crt_zs), 4), round(-max(crt_ys), 4)],
        "max": [round(max(crt_xs), 4), round(max(crt_zs), 4), round(-min(crt_ys), 4)],
        "size": [
            round(max(crt_xs) - min(crt_xs), 4),
            round(max(crt_zs) - min(crt_zs), 4),
            round(max(crt_ys) - min(crt_ys), 4),
        ],
    }

    scr_verts_world = [screen.matrix_world @ v.co for v in screen.data.vertices]
    scr_xs = [v.x for v in scr_verts_world]
    scr_ys = [v.y for v in scr_verts_world]
    scr_zs = [v.z for v in scr_verts_world]
    screen_center_three = [
        round(0.5 * (min(scr_xs) + max(scr_xs)), 4),
        round(0.5 * (min(scr_zs) + max(scr_zs)), 4),
        round(-min(scr_ys), 4),
    ]

    manifest = inspect_glb.write_export_manifest(
        str(EXPORT_PATH),
        str(REVIEW_DIR / "export_manifest.json"),
        extra={
            "asset_id": ASSET_ID,
            "forward_axis_three": "+Z",
            "screen_surface_uv_verified": True,
            "screen_center_three": screen_center_three,
            "screen_size_m": [round(max(scr_xs) - min(scr_xs), 4), round(max(scr_zs) - min(scr_zs), 4)],
            "crt_monitor_body_bounds_three": crt_bounds_three,
            "recommended_terminal_camera_three": {
                "pos": [0.0, 0.875, 1.72],
                "target": [0.0, 0.875, 0.0],
                "fov": 42,
            },
            "warnings": warnings_list,
        },
    )

    return {
        "blend_path": str(BLEND_PATH),
        "export_path": str(EXPORT_PATH),
        "manifest_path": str(REVIEW_DIR / "export_manifest.json"),
        "total_triangles": manifest["total_triangles"],
        "glb_bytes": manifest["glb_bytes"],
        "nodes": manifest["nodes"],
        "warnings": manifest["warnings"],
        "render_files": rendered,
    }


if __name__ == "__main__":
    result = build()
    print("BUILD_RESULT:", result)
