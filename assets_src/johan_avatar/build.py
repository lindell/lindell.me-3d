"""Deterministic Blender build script for the Hero character asset `johan_avatar`.

Generates:
- `assets_src/johan_avatar/tex_johan_sweater.png` (256x256 sRGB fair-isle & rib knit)
- `assets_src/johan_avatar/johan_avatar.blend`
- `public/assets/models/johan_avatar.glb`
- Review turntable + posed waving renders + export_manifest.json in REVIEW_DIR

Usage:
    Run inside `execute_blender_code_for_cli` or via:
    blender --background --python /home/lindell/DevZone/lindell_me_3d/assets_src/johan_avatar/build.py
"""
from __future__ import annotations

import math
import os
import shutil
import struct
import sys
import zlib
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
ASSET_ID = "johan_avatar"
SRC_DIR = Path(__file__).resolve().parent
BLEND_PATH = SRC_DIR / f"{ASSET_ID}.blend"
SWEATER_TEX_PATH = SRC_DIR / "tex_johan_sweater.png"
EXPORT_PATH = REPO_ROOT / "public" / "assets" / "models" / f"{ASSET_ID}.glb"
DEFAULT_REVIEW_DIR = (
    REPO_ROOT
    / ".oneshot"
    / "features"
    / "004_character_peek"
    / "reviews"
    / "assets"
    / ASSET_ID
    / "rev_step_02_c"
    / "iter_1"
)


def _resolve_review_dir() -> Path:
    env_dir = os.environ.get("JOHAN_AVATAR_REVIEW_DIR")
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


# ---------------------------------------------------------------------------
# Strict Hierarchical Pivot Coordinates (Blender Z-up, facing -Y -> Three.js +Z)
# ~1:3.5 squat vinyl-toy proportions aligned to CRT top bezel (1.18m) & pedestal (0.42m)
# ---------------------------------------------------------------------------
TORSO_PIVOT_BL = Vector((0.0, 0.0, 0.43))
HEAD_PIVOT_LOCAL_BL = Vector((0.0, 0.0, 0.37))
ARM_RIGHT_PIVOT_LOCAL_BL = Vector((-0.176, 0.0, 0.272))
ARM_LEFT_PIVOT_LOCAL_BL = Vector((0.176, 0.0, 0.272))
FOREARM_PIVOT_LOCAL_BL = Vector((0.0, 0.0, -0.132))

REQUIRED_NODE_NAMES = [
    "AvatarRoot",
    "LegsLower",
    "TorsoPivot",
    "TorsoSweater",
    "HeadPivot",
    "HeadMesh",
    "GlassesFrame",
    "GlassesLenses",
    "ArmRightPivot",
    "ArmRightUpper",
    "ArmRightForearmPivot",
    "ArmRightForearm",
    "ArmLeftPivot",
    "ArmLeftUpper",
    "ArmLeftForearmPivot",
    "ArmLeftForearm",
]


# ---------------------------------------------------------------------------
# Pure-Python sRGB PNG Texture Generator (256x256 Nordic Fair-Isle Knit)
# ---------------------------------------------------------------------------
def _hex_to_rgb(hex_str: str) -> tuple[int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _write_rgb_png(
    path: Path, width: int, height: int, pixels_top_down: list[tuple[int, int, int, int]]
) -> None:
    raw_rows = bytearray()
    for y in range(height):
        raw_rows.append(0)
        row_start = y * width
        for x in range(width):
            r, g, b, _a = pixels_top_down[row_start + x]
            raw_rows.extend((r, g, b))

    def chunk(tag: bytes, payload: bytes) -> bytes:
        return (
            struct.pack(">I", len(payload))
            + tag
            + payload
            + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    srgb_chunk = chunk(b"sRGB", b"\x00")
    idat = zlib.compress(bytes(raw_rows), level=9)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + srgb_chunk
        + chunk(b"IDAT", idat)
        + chunk(b"IEND", b"")
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png_bytes)


def generate_sweater_texture(out_path: Path) -> None:
    """Generate crisp 256x256 sRGB Nordic fair-isle knit + ribbed cuffs/hem/collar texture.

    UV vertical layout (v = 0 at bottom, v = 1 at top -> row = (1 - v) * 255):
      - v in [0.00, 0.16]: Bottom hem & sleeve cuffs (vertical #DDD0BC / #F5EFE2 ribs)
      - v in [0.16, 0.44]: Solid bright warm cream #F5EFE2 mid/lower body & lower sleeve
      - v in [0.44, 0.78]: 360-deg fine Nordic fair-isle chest/shoulder yoke (#7E6654 & #BBA890),
                           20 crisp repeats around circumference with delicate open stitch blocks
      - v in [0.78, 0.88]: Solid warm cream #F5EFE2 upper shoulder slope
      - v in [0.88, 1.00]: Crew neck ribbed collar (#DDD0BC / #F5EFE2 vertical ribs)
    """
    w, h = 256, 256
    c_cream = _hex_to_rgb("#F5EFE2")
    c_taupe = _hex_to_rgb("#7E6654")
    c_sand = _hex_to_rgb("#BBA890")
    c_rib = _hex_to_rgb("#DDD0BC")
    c_rib_edge = _hex_to_rgb("#CEBFA8")

    repeats = 20.0
    # Delicate open Nordic fair-isle diamond & X-chevron motifs (cream stitches breathe inside)
    diamond_pattern = [
        "00011000",
        "00122100",
        "01200210",
        "12011021",
        "12011021",
        "01200210",
        "00122100",
        "00011000",
    ]
    chevron_motif = [
        "10022001",
        "01011010",
        "00100100",
        "01022010",
        "10000001",
    ]

    pixels: list[tuple[int, int, int, int]] = []
    for y in range(h):
        v = 1.0 - (y + 0.5) / h
        for x in range(w):
            rgb = c_cream

            if v < 0.16:
                if 0.148 <= v < 0.16:
                    rgb = c_rib_edge
                else:
                    rgb = c_rib if (x // 4) % 2 == 0 else c_cream
            elif v >= 0.88:
                if 0.88 <= v < 0.892:
                    rgb = c_rib_edge
                else:
                    rgb = c_rib if (x // 4) % 2 == 0 else c_cream
            elif 0.44 <= v < 0.78:
                tile_phase_8 = int((x / w) * repeats * 8.0) % 8
                dash_even = (int((x / w) * (repeats * 2.0)) % 2) == 0
                if 0.448 <= v < 0.466:
                    rgb = c_sand if dash_even else c_cream
                elif 0.478 <= v < 0.494:
                    rgb = c_taupe
                elif 0.508 <= v < 0.618:
                    ty = int(((v - 0.508) / (0.618 - 0.508)) * 8.0)
                    ty = max(0, min(7, ty))
                    ch = diamond_pattern[ty][tile_phase_8]
                    if ch == "1":
                        rgb = c_taupe
                    elif ch == "2":
                        rgb = c_sand
                elif 0.632 <= v < 0.648:
                    rgb = c_taupe
                elif 0.662 <= v < 0.742:
                    ty = int(((v - 0.662) / (0.742 - 0.662)) * 5.0)
                    ty = max(0, min(4, ty))
                    ch = chevron_motif[ty][tile_phase_8]
                    if ch == "1":
                        rgb = c_taupe
                    elif ch == "2":
                        rgb = c_sand
                elif 0.754 <= v < 0.772:
                    rgb = c_sand if dash_even else c_cream

            pixels.append((rgb[0], rgb[1], rgb[2], 255))

    _write_rgb_png(out_path, w, h, pixels)


# ---------------------------------------------------------------------------
# Scene & Material Helpers
# ---------------------------------------------------------------------------
def _clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _get_or_create_collection(name: str) -> bpy.types.Collection:
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def _make_pbr_material(
    name: str,
    hex_color: str,
    roughness: float = 0.72,
    metallic: float = 0.0,
    specular: float = 0.30,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = review_studio.srgb_hex_to_linear(hex_color)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = "BLEND"
    return mat


def _make_sweater_material(name: str, img_path: Path) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(img_path), check_existing=True)
    img.colorspace_settings.name = "sRGB"
    img.pack()
    tex_node.image = img
    tex_node.interpolation = "Closest"
    tex_node.extension = "REPEAT"
    if bsdf is not None:
        bsdf.inputs["Roughness"].default_value = 0.80
        bsdf.inputs["Metallic"].default_value = 0.0
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.22
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def _create_empty(
    name: str,
    col: bpy.types.Collection,
    location: Vector | tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.06
    obj.location = Vector(location)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _finalize_bmesh_to_object(
    bm: bmesh.types.BMesh,
    name: str,
    col: bpy.types.Collection,
    materials: list[bpy.types.Material],
    location: Vector | tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    # Triangulate explicitly before recalculating normals so non-planar quads
    # produce strictly planar per-triangle normals (100% flat-shaded in glTF).
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = False
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = False
    for mat in materials:
        mesh.materials.append(mat)

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


# ---------------------------------------------------------------------------
# Low-Poly BMesh Geometry Primitives
# ---------------------------------------------------------------------------
def _add_lofted_rings(
    bm: bmesh.types.BMesh,
    rings: list[list[Vector]],
    mat_indices: list[int] | int = 0,
    cap_bottom: bool = True,
    cap_top: bool = True,
    cap_bottom_mat: int | None = None,
    cap_top_mat: int | None = None,
    uv_layer: bmesh.types.BMLayerItem | None = None,
    ring_vs: list[float] | None = None,
    strip_vs: list[tuple[float, float]] | None = None,
    u_offset: float = 0.0,
    u_scale: float = 1.0,
) -> None:
    """Create a closed watertight lofted shell from aligned cross-section rings."""
    bm_rings: list[list[bmesh.types.BMVert]] = []
    for ring in rings:
        bm_rings.append([bm.verts.new(p) for p in ring])

    n_seg = len(rings[0])
    n_rings = len(rings)

    for r_idx in range(n_rings - 1):
        r0 = bm_rings[r_idx]
        r1 = bm_rings[r_idx + 1]
        m_idx = mat_indices[r_idx] if isinstance(mat_indices, list) else mat_indices
        if strip_vs is not None:
            v0, v1 = strip_vs[r_idx]
        elif ring_vs is not None:
            v0, v1 = ring_vs[r_idx], ring_vs[r_idx + 1]
        else:
            v0, v1 = 0.0, 0.0

        for i in range(n_seg):
            j = (i + 1) % n_seg
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = m_idx
            f.smooth = False
            if uv_layer is not None and (ring_vs is not None or strip_vs is not None):
                u0 = u_offset + u_scale * (i / n_seg)
                u1 = u_offset + u_scale * ((i + 1) / n_seg)
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)

    if cap_bottom and n_rings >= 1:
        f_bot = bm.faces.new(list(reversed(bm_rings[0])))
        f_bot.material_index = (
            cap_bottom_mat
            if cap_bottom_mat is not None
            else (mat_indices[0] if isinstance(mat_indices, list) else mat_indices)
        )
        f_bot.smooth = False
        if uv_layer is not None and (ring_vs is not None or strip_vs is not None):
            v_bot = strip_vs[0][0] if strip_vs is not None else ring_vs[0]  # type: ignore[index]
            for lp in f_bot.loops:
                lp[uv_layer].uv = (0.5, v_bot)

    if cap_top and n_rings >= 1:
        f_top = bm.faces.new(bm_rings[-1])
        f_top.material_index = (
            cap_top_mat
            if cap_top_mat is not None
            else (mat_indices[-1] if isinstance(mat_indices, list) else mat_indices)
        )
        f_top.smooth = False
        if uv_layer is not None and (ring_vs is not None or strip_vs is not None):
            v_top = strip_vs[-1][1] if strip_vs is not None else ring_vs[-1]  # type: ignore[index]
            for lp in f_top.loops:
                lp[uv_layer].uv = (0.5, v_top)


def _ellipse_ring(
    cx: float,
    cy: float,
    cz: float,
    rx: float,
    ry: float,
    n_seg: int = 8,
    phase: float = 0.0,
    yaw_rad: float = 0.0,
) -> list[Vector]:
    cos_y = math.cos(yaw_rad)
    sin_y = math.sin(yaw_rad)
    pts: list[Vector] = []
    for i in range(n_seg):
        a = phase + (2.0 * math.pi * i) / n_seg
        lx = -rx * math.sin(a)
        ly = ry * math.cos(a)
        wx = cx + lx * cos_y - ly * sin_y
        wy = cy + lx * sin_y + ly * cos_y
        pts.append(Vector((wx, wy, cz)))
    return pts


def _chamfer_box_ring(
    cx: float,
    cy: float,
    cz: float,
    rx: float,
    ry: float,
    chamfer: float = 0.28,
) -> list[Vector]:
    kx = rx * chamfer
    ky = ry * chamfer
    raw = [
        (kx, ry),
        (-kx, ry),
        (-rx, ky),
        (-rx, -ky),
        (-kx, -ry),
        (kx, -ry),
        (rx, -ky),
        (rx, ky),
    ]
    return [Vector((cx + x, cy + y, cz)) for x, y in raw]


def _add_prism_box(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    mat_idx: int = 0,
    rot_euler: tuple[float, float, float] = (0.0, 0.0, 0.0),
    taper_top: tuple[float, float] = (1.0, 1.0),
    subdiv_y: int = 1,
) -> None:
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    rot_m = Euler(rot_euler, "XYZ").to_matrix()
    c_vec = Vector(center)

    rings: list[list[Vector]] = []
    for iy in range(subdiv_y + 1):
        ty = -hy + (2.0 * hy * iy) / subdiv_y
        pts_local = [
            Vector((-hx * taper_top[0], ty * taper_top[1], hz)),
            Vector((hx * taper_top[0], ty * taper_top[1], hz)),
            Vector((hx, ty, -hz)),
            Vector((-hx, ty, -hz)),
        ]
        rings.append([c_vec + (rot_m @ p) for p in pts_local])

    _add_lofted_rings(bm, rings, mat_indices=mat_idx, cap_bottom=True, cap_top=True)


def _add_octa_sphere(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    radii: tuple[float, float, float],
    mat_idx: int = 0,
    n_seg: int = 8,
    n_lat: int = 4,
    uv_layer: bmesh.types.BMLayerItem | None = None,
    uv_pt: tuple[float, float] = (0.5, 0.28),
) -> None:
    cx, cy, cz = center
    rx, ry, rz = radii
    rings: list[list[Vector]] = []
    for il in range(1, n_lat):
        phi = -0.5 * math.pi + math.pi * (il / n_lat)
        cphi = math.cos(phi)
        sphi = math.sin(phi)
        rings.append(_ellipse_ring(cx, cy, cz + rz * sphi, rx * cphi, ry * cphi, n_seg=n_seg))

    bot_v = bm.verts.new((cx, cy, cz - rz))
    top_v = bm.verts.new((cx, cy, cz + rz))

    bm_rings = [[bm.verts.new(p) for p in r] for r in rings]
    for i in range(n_seg):
        j = (i + 1) % n_seg
        f = bm.faces.new((bot_v, bm_rings[0][j], bm_rings[0][i]))
        f.material_index = mat_idx
        f.smooth = False
        if uv_layer is not None:
            for lp in f.loops:
                lp[uv_layer].uv = uv_pt

    for r_idx in range(len(bm_rings) - 1):
        r0, r1 = bm_rings[r_idx], bm_rings[r_idx + 1]
        for i in range(n_seg):
            j = (i + 1) % n_seg
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = mat_idx
            f.smooth = False
            if uv_layer is not None:
                for lp in f.loops:
                    lp[uv_layer].uv = uv_pt

    top_ring = bm_rings[-1]
    for i in range(n_seg):
        j = (i + 1) % n_seg
        f = bm.faces.new((top_ring[i], top_ring[j], top_v))
        f.material_index = mat_idx
        f.smooth = False
        if uv_layer is not None:
            for lp in f.loops:
                lp[uv_layer].uv = uv_pt


# ---------------------------------------------------------------------------
# Part Builders
# ---------------------------------------------------------------------------
def _build_legs_lower(
    col: bpy.types.Collection,
    parent: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build grounded sneakers (Z=0.000), rolled cuffs, slate trousers, and smooth pelvis."""
    bm = bmesh.new()
    mat_list = [
        mats["pants"],
        mats["pants_cuff"],
        mats["sneaker"],
        mats["sneaker_trim"],
    ]

    # Pelvis / hips block smoothly aligned with upper pant legs (overlaps TorsoPivot Z=0.43 cleanly)
    pelvis_rings = [
        _chamfer_box_ring(0.0, 0.0, 0.285, 0.128, 0.072, chamfer=0.42),
        _chamfer_box_ring(0.0, 0.0, 0.335, 0.146, 0.084, chamfer=0.40),
        _chamfer_box_ring(0.0, 0.0, 0.390, 0.148, 0.088, chamfer=0.38),
        _chamfer_box_ring(0.0, 0.0, 0.455, 0.138, 0.085, chamfer=0.38),
    ]
    _add_lofted_rings(bm, pelvis_rings, mat_indices=0)

    for side in (-1.0, 1.0):
        leg_x = side * 0.080
        foot_yaw = side * math.radians(-6.0)

        pant_rings = [
            _ellipse_ring(leg_x, 0.0, 0.112, 0.052, 0.055, n_seg=8, phase=math.pi / 8.0),
            _ellipse_ring(leg_x, 0.0, 0.205, 0.058, 0.062, n_seg=8, phase=math.pi / 8.0),
            _ellipse_ring(leg_x, 0.0, 0.310, 0.065, 0.068, n_seg=8, phase=math.pi / 8.0),
            _ellipse_ring(leg_x * 0.92, 0.0, 0.365, 0.062, 0.066, n_seg=8, phase=math.pi / 8.0),
        ]
        _add_lofted_rings(bm, pant_rings, mat_indices=0)

        # Chunky rolled cuff
        cuff_rings = [
            _ellipse_ring(leg_x, 0.0, 0.078, 0.060, 0.063, n_seg=8, phase=math.pi / 8.0),
            _ellipse_ring(leg_x, 0.0, 0.120, 0.062, 0.065, n_seg=8, phase=math.pi / 8.0),
        ]
        _add_lofted_rings(bm, cuff_rings, mat_indices=1)

        # Chunky sneaker outsole flush at Z = 0.000
        sole_y = -0.032
        sole_rings = [
            _chamfer_box_ring(leg_x, sole_y, 0.000, 0.060, 0.104, chamfer=0.40),
            _chamfer_box_ring(leg_x, sole_y, 0.022, 0.062, 0.106, chamfer=0.40),
        ]
        cos_f, sin_f = math.cos(foot_yaw), math.sin(foot_yaw)
        for ring in sole_rings:
            for p in ring:
                dx, dy = p.x - leg_x, p.y
                p.x = leg_x + dx * cos_f - dy * sin_f
                p.y = dx * sin_f + dy * cos_f
        _add_lofted_rings(bm, sole_rings, mat_indices=3)

        # Sneaker upper (#EFECE4)
        upper_rings = [
            _chamfer_box_ring(leg_x, sole_y + 0.004, 0.020, 0.057, 0.100, chamfer=0.40),
            _chamfer_box_ring(leg_x, sole_y + 0.015, 0.052, 0.053, 0.082, chamfer=0.40),
            _chamfer_box_ring(leg_x, sole_y + 0.030, 0.082, 0.049, 0.060, chamfer=0.40),
        ]
        for ring in upper_rings:
            for p in ring:
                dx, dy = p.x - leg_x, p.y
                p.x = leg_x + dx * cos_f - dy * sin_f
                p.y = dx * sin_f + dy * cos_f
        _add_lofted_rings(bm, upper_rings, mat_indices=2)

        # Crisp proud grey lace bars across sneaker instep front slope
        for ly_off, lz in [(-0.093, 0.056), (-0.082, 0.066), (-0.071, 0.075)]:
            bx = leg_x - ly_off * sin_f
            by = ly_off * cos_f
            _add_prism_box(
                bm,
                center=(bx, by, lz),
                size=(0.050, 0.011, 0.008),
                mat_idx=3,
                rot_euler=(math.radians(38.0), 0.0, foot_yaw),
            )

    return _finalize_bmesh_to_object(bm, "LegsLower", col, mat_list, location=(0.0, 0.0, 0.0), parent=parent)


def _build_torso_sweater(
    col: bpy.types.Collection,
    parent: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build chunky Nordic knit sweater torso with smooth cream sloped shoulders & ribbed collar/hem."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    mat_list = [mats["sweater"]]

    rings = [
        _chamfer_box_ring(0.0, 0.0, -0.022, 0.158, 0.102, chamfer=0.35),  # hem bottom (world 0.408m, flush w/ pedestal 0.42m)
        _chamfer_box_ring(0.0, 0.0, 0.032, 0.166, 0.108, chamfer=0.35),   # rib top
        _chamfer_box_ring(0.0, 0.0, 0.138, 0.172, 0.112, chamfer=0.35),   # mid belly
        _chamfer_box_ring(0.0, 0.0, 0.215, 0.184, 0.112, chamfer=0.35),   # chest fair-isle center
        _chamfer_box_ring(0.0, 0.0, 0.290, 0.194, 0.106, chamfer=0.38),   # smooth shoulder socket
        _chamfer_box_ring(0.0, 0.0, 0.332, 0.164, 0.094, chamfer=0.40),   # smooth sloped shoulder
        _chamfer_box_ring(0.0, 0.0, 0.362, 0.096, 0.078, chamfer=0.38),   # collar base
    ]
    # Uniform spacing across fine fair-isle band [0.435, 0.780] + pure cream shoulders [0.835, 0.870]
    ring_vs = [0.015, 0.155, 0.435, 0.605, 0.780, 0.835, 0.870]
    _add_lofted_rings(
        bm,
        rings,
        mat_indices=0,
        cap_bottom=True,
        cap_top=True,
        uv_layer=uv_layer,
        ring_vs=ring_vs,
    )

    # Raised ribbed crew collar ring (mapped exclusively to v in [0.885, 0.990])
    collar_rings = [
        _ellipse_ring(0.0, 0.0, 0.354, 0.092, 0.078, n_seg=10),
        _ellipse_ring(0.0, 0.0, 0.372, 0.094, 0.080, n_seg=10),
        _ellipse_ring(0.0, 0.0, 0.388, 0.084, 0.070, n_seg=10),
    ]
    _add_lofted_rings(
        bm,
        collar_rings,
        mat_indices=0,
        cap_bottom=True,
        cap_top=True,
        uv_layer=uv_layer,
        ring_vs=[0.885, 0.938, 0.990],
    )

    return _finalize_bmesh_to_object(bm, "TorsoSweater", col, mat_list, location=(0.0, 0.0, 0.0), parent=parent)


def _build_arm_upper(
    name: str,
    side: float,
    col: bpy.types.Collection,
    parent: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build plump upper sweater sleeve + pivot-centered shoulder & elbow overlap spheres."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    mat_list = [mats["sweater"]]

    # Shoulder socket sphere centered at ArmPivot (0, 0, 0) tucked cleanly beneath sloped
    # torso shoulder so rest silhouette curves smoothly without boxy shoulder-pad bumps.
    _add_octa_sphere(
        bm,
        center=(0.0, 0.0, 0.0),
        radii=(0.046, 0.046, 0.044),
        mat_idx=0,
        n_seg=8,
        n_lat=4,
        uv_layer=uv_layer,
        uv_pt=(0.5, 0.85),
    )

    # Single watertight closed upper sleeve using per-strip UVs (9 exact repeats of 20 -> zero seam)
    sleeve_rings = [
        _ellipse_ring(0.0, 0.0, 0.004, 0.045, 0.045, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.0, -0.020, 0.050, 0.049, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.0, -0.088, 0.050, 0.049, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.0, -0.112, 0.050, 0.049, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.0, -0.134, 0.050, 0.049, n_seg=8, phase=math.pi / 8.0),
    ]
    _add_lofted_rings(
        bm,
        sleeve_rings,
        mat_indices=0,
        cap_bottom=True,
        cap_top=True,
        uv_layer=uv_layer,
        strip_vs=[
            (0.845, 0.785),
            (0.785, 0.435),
            (0.350, 0.285),
            (0.285, 0.220),
        ],
        u_scale=0.45,
    )

    # Plump cream elbow overlap sphere centered at ForearmPivot (-0.132)
    _add_octa_sphere(
        bm,
        center=(0.0, 0.0, -0.132),
        radii=(0.050, 0.049, 0.050),
        mat_idx=0,
        n_seg=8,
        n_lat=3,
        uv_layer=uv_layer,
        uv_pt=(0.5, 0.28),
    )

    return _finalize_bmesh_to_object(bm, name, col, mat_list, location=(0.0, 0.0, 0.0), parent=parent)


def _build_arm_forearm(
    name: str,
    side: float,
    col: bpy.types.Collection,
    parent: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build plump lower sweater sleeve + ribbed wrist cuff + larger open-paddle mitten hand."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    mat_list = [mats["sweater"], mats["skin"], mats["skin_shaded"]]

    # Elbow overlap sphere matching ArmUpper exactly for seamless 90+ deg bends
    _add_octa_sphere(
        bm,
        center=(0.0, 0.0, 0.0),
        radii=(0.050, 0.049, 0.050),
        mat_idx=0,
        n_seg=8,
        n_lat=3,
        uv_layer=uv_layer,
        uv_pt=(0.5, 0.28),
    )

    # Plump lower cream sleeve + ribbed wrist cuff
    sleeve_rings = [
        _ellipse_ring(0.0, 0.0, 0.004, 0.050, 0.049, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.0, -0.084, 0.048, 0.047, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.0, -0.088, 0.051, 0.049, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.0, -0.122, 0.050, 0.048, n_seg=8, phase=math.pi / 8.0),
    ]
    _add_lofted_rings(
        bm,
        sleeve_rings,
        mat_indices=0,
        cap_bottom=True,
        cap_top=True,
        uv_layer=uv_layer,
        ring_vs=[0.300, 0.175, 0.145, 0.015],
        u_scale=0.5,
    )

    # Wrist connector
    _add_octa_sphere(
        bm,
        center=(0.0, 0.0, -0.124),
        radii=(0.034, 0.015, 0.020),
        mat_idx=2,
        n_seg=8,
        n_lat=3,
    )

    # Larger (~1.18x), flatter open-paddle cartoon mitten hand (palm faces -Y front)
    hand_rings = [
        _chamfer_box_ring(0.0, -0.002, -0.126, 0.040, 0.0135, chamfer=0.32),
        _chamfer_box_ring(0.0, -0.003, -0.172, 0.058, 0.0140, chamfer=0.28),
        _chamfer_box_ring(0.0, -0.004, -0.228, 0.056, 0.0130, chamfer=0.30),
        _chamfer_box_ring(0.0, -0.004, -0.256, 0.044, 0.0110, chamfer=0.36),
        _chamfer_box_ring(0.0, -0.004, -0.266, 0.030, 0.0085, chamfer=0.42),
    ]
    _add_lofted_rings(bm, hand_rings, mat_indices=1)

    # Distinct splayed paddle thumb angled 40 deg outward on `side` (-X on Right hand -> inner/CRT side when waving)
    _add_prism_box(
        bm,
        center=(side * 0.060, -0.003, -0.172),
        size=(0.032, 0.021, 0.074),
        mat_idx=1,
        rot_euler=(math.radians(-2.0), side * math.radians(-40.0), 0.0),
        taper_top=(0.80, 0.78),
    )

    return _finalize_bmesh_to_object(bm, name, col, mat_list, location=(0.0, 0.0, 0.0), parent=parent)


def _build_head_mesh(
    col: bpy.types.Collection,
    parent: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> bpy.types.Object:
    """Build stylized low-poly head, neck, tousled hair, eyes, brows, smile, and ginger beard."""
    bm = bmesh.new()
    mat_list = [
        mats["skin"],
        mats["skin_shaded"],
        mats["hair_top"],
        mats["hair_base"],
        mats["beard"],
        mats["brow"],
        mats["eye"],
        mats["teeth"],
        mats["mouth_inner"],
    ]

    # 1. Chunky neck embedded cleanly inside collar and head base
    neck_rings = [
        _ellipse_ring(0.0, 0.008, -0.050, 0.072, 0.070, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.008, 0.015, 0.070, 0.068, n_seg=8, phase=math.pi / 8.0),
        _ellipse_ring(0.0, 0.008, 0.090, 0.075, 0.073, n_seg=8, phase=math.pi / 8.0),
    ]
    _add_lofted_rings(bm, neck_rings, mat_indices=1)

    # 2. Main head / cranium / face hull (wider, rounder vinyl-toy proportions: rx=0.196m, +14% X width)
    # Rear jaw/occiput (y > 0) stays clean shaded peach skin (slot 1) beneath chestnut hair nape
    head_rings = [
        _chamfer_box_ring(0.0, 0.009, 0.056, 0.134, 0.116, chamfer=0.44),
        _chamfer_box_ring(0.0, 0.007, 0.125, 0.178, 0.152, chamfer=0.40),
        _chamfer_box_ring(0.0, 0.002, 0.242, 0.196, 0.166, chamfer=0.36),
        _chamfer_box_ring(0.0, 0.002, 0.362, 0.194, 0.164, chamfer=0.38),
        _chamfer_box_ring(0.0, 0.009, 0.435, 0.160, 0.140, chamfer=0.42),
    ]
    _add_lofted_rings(bm, head_rings, mat_indices=[1, 0, 0, 0], cap_bottom_mat=1)

    # 3. Faceted low-poly ears (widened to match rx=0.196m head)
    for side in (-1.0, 1.0):
        _add_prism_box(
            bm,
            center=(side * 0.205, 0.009, 0.232),
            size=(0.044, 0.058, 0.094),
            mat_idx=0,
            rot_euler=(math.radians(-6.0), side * math.radians(8.0), side * math.radians(14.0)),
            taper_top=(0.88, 0.88),
        )
        _add_prism_box(
            bm,
            center=(side * 0.210, -0.013, 0.232),
            size=(0.023, 0.018, 0.054),
            mat_idx=1,
            rot_euler=(math.radians(-6.0), side * math.radians(8.0), side * math.radians(14.0)),
        )

    # 4. Chunky angular nose
    nose_rings = [
        _chamfer_box_ring(0.0, -0.160, 0.195, 0.031, 0.026, chamfer=0.36),
        _chamfer_box_ring(0.0, -0.176, 0.214, 0.033, 0.031, chamfer=0.36),
        _chamfer_box_ring(0.0, -0.168, 0.262, 0.020, 0.020, chamfer=0.36),
    ]
    _add_lofted_rings(bm, nose_rings, mat_indices=[0, 0], cap_bottom_mat=0, cap_top_mat=0)

    # 5. Bold steel-blue cartoon oval eyes (#1F4B7A) clear behind sleeker lenses
    for side in (-1.0, 1.0):
        eye_x = side * 0.084
        e_back: list[Vector] = []
        e_front: list[Vector] = []
        for i in range(8):
            a = (2.0 * math.pi * i) / 8.0
            e_back.append(Vector((eye_x + 0.022 * math.cos(a), -0.159, 0.264 + 0.034 * math.sin(a))))
            e_front.append(Vector((eye_x + 0.021 * math.cos(a), -0.176, 0.264 + 0.032 * math.sin(a))))
        _add_lofted_rings(bm, [e_back, e_front], mat_indices=6)

    # 6. Friendly arched sandy-brown eyebrows (#A67232)
    for side in (-1.0, 1.0):
        _add_prism_box(
            bm,
            center=(side * 0.084, -0.170, 0.340),
            size=(0.066, 0.017, 0.018),
            mat_idx=5,
            rot_euler=(0.0, side * math.radians(6.0), 0.0),
        )

    # 7. Fuller, softer-tilted U-shaped faceted sandy-ginger beard & mustache (#C87942)
    # Forward-angled lower chin facets retain warm sandy-ginger value under scene lighting
    beard_lower_rings = [
        _chamfer_box_ring(0.0, -0.056, 0.018, 0.102, 0.070, chamfer=0.52),
        _chamfer_box_ring(0.0, -0.064, 0.054, 0.150, 0.086, chamfer=0.48),
        _chamfer_box_ring(0.0, -0.068, 0.102, 0.182, 0.092, chamfer=0.46),
        _chamfer_box_ring(0.0, -0.052, 0.152, 0.188, 0.076, chamfer=0.44),
    ]
    _add_lofted_rings(bm, beard_lower_rings, mat_indices=4)

    # Tapered cheek beard blending softly up into chestnut sideburns
    for side in (-1.0, 1.0):
        _add_prism_box(
            bm,
            center=(side * 0.140, -0.092, 0.132),
            size=(0.062, 0.088, 0.060),
            mat_idx=4,
            rot_euler=(0.0, 0.0, side * math.radians(-18.0)),
            taper_top=(0.82, 0.85),
        )
        _add_prism_box(
            bm,
            center=(side * 0.183, -0.040, 0.238),
            size=(0.032, 0.058, 0.132),
            mat_idx=3,
        )

    # Lifted arched 3-segment mustache framing joyful wide toothy grin cleanly
    _add_prism_box(
        bm,
        center=(0.0, -0.164, 0.168),
        size=(0.100, 0.028, 0.023),
        mat_idx=4,
    )
    for side in (-1.0, 1.0):
        _add_prism_box(
            bm,
            center=(side * 0.066, -0.158, 0.154),
            size=(0.054, 0.028, 0.022),
            mat_idx=4,
            rot_euler=(0.0, side * math.radians(20.0), side * math.radians(-14.0)),
        )

    # 8. Joyful Bright White Toothy Grin: prominent curved white teeth crescent (#F7F3EC)
    # over a slimmer, slightly recessed warm coral mouth cavity (#A8444A)
    mouth_back: list[Vector] = []
    mouth_front: list[Vector] = []
    for i in range(8):
        a = (2.0 * math.pi * i) / 8.0
        ca, sa = math.cos(a), math.sin(a)
        mx = 0.076 * ca
        corner_lift = 0.008 * (ca * ca)
        mz = 0.126 + corner_lift + (0.018 * sa if sa > 0 else 0.025 * sa)
        mouth_back.append(Vector((mx, -0.150, mz)))
        mouth_front.append(Vector((mx * 0.96, -0.169, mz)))
    _add_lofted_rings(bm, [mouth_back, mouth_front], mat_indices=8)

    # Prominent bright white curved upper-teeth crescent dominating the smile through 480x270 pixelation
    teeth_back: list[Vector] = []
    teeth_front: list[Vector] = []
    teeth_profile = [
        (-0.064, 0.129),
        (-0.034, 0.121),
        (0.0, 0.119),
        (0.034, 0.121),
        (0.064, 0.129),
        (0.062, 0.152),
        (0.0, 0.150),
        (-0.062, 0.152),
    ]
    for tx, tz in teeth_profile:
        teeth_back.append(Vector((tx, -0.163, tz)))
        teeth_front.append(Vector((tx * 0.98, -0.175, tz)))
    _add_lofted_rings(bm, [teeth_back, teeth_front], mat_indices=7)

    # 9. Broader, Lower Tousled Golden-Brown Hair Crown & Smoothly Blended Rear Dome
    # Widened side hair temples blending cleanly into sideburns, hairline & rear dome (zero crease or back overhang!)
    for side in (-1.0, 1.0):
        temple_rings = [
            _chamfer_box_ring(side * 0.168, 0.012, 0.278, 0.032, 0.096, chamfer=0.42),
            _chamfer_box_ring(side * 0.174, 0.008, 0.354, 0.032, 0.114, chamfer=0.42),
            _chamfer_box_ring(side * 0.160, 0.006, 0.427, 0.030, 0.102, chamfer=0.42),
        ]
        _add_lofted_rings(bm, temple_rings, mat_indices=[2, 2], cap_bottom_mat=3, cap_top_mat=2)

    # Smooth rear dome covering occiput cleanly and tapering flush into nape (zero peach bar or step!)
    rear_hair_rings = [
        _chamfer_box_ring(0.0, 0.098, 0.110, 0.152, 0.064, chamfer=0.45),
        _chamfer_box_ring(0.0, 0.088, 0.165, 0.188, 0.088, chamfer=0.44),
        _chamfer_box_ring(0.0, 0.070, 0.245, 0.204, 0.112, chamfer=0.43),
        _chamfer_box_ring(0.0, 0.044, 0.345, 0.208, 0.136, chamfer=0.42),
        _chamfer_box_ring(0.0, 0.018, 0.435, 0.198, 0.148, chamfer=0.42),
        _chamfer_box_ring(0.0, 0.014, 0.488, 0.154, 0.124, chamfer=0.44),
    ]
    _add_lofted_rings(bm, rear_hair_rings, mat_indices=[3, 2, 2, 2, 2], cap_bottom_mat=3, cap_top_mat=2)

    # Sculpted swept forehead hairline tucked inside brow at bottom so zero dark overhang crease forms
    hairline_rings = [
        _chamfer_box_ring(0.0, -0.062, 0.376, 0.186, 0.086, chamfer=0.42),
        _chamfer_box_ring(0.0, -0.072, 0.405, 0.188, 0.098, chamfer=0.42),
        _chamfer_box_ring(0.008, -0.068, 0.438, 0.182, 0.098, chamfer=0.42),
        _chamfer_box_ring(0.016, -0.044, 0.470, 0.164, 0.086, chamfer=0.42),
    ]
    _add_lofted_rings(bm, hairline_rings, mat_indices=[2, 2, 2], cap_bottom_mat=2, cap_top_mat=2)

    # Broad, lower swept golden-brown crown tufts (#C48E3D) spanning full brow width with crisp wedge tips
    # Cresting around local z ~0.588m -> world ~1.388m cleanly above CRT without narrow cone peak
    tufts = [
        ((-0.118, -0.026, 0.460), (0.132, 0.162, 0.128), (10.0, -16.0, 12.0), 2),
        ((-0.056, -0.048, 0.488), (0.152, 0.174, 0.154), (12.0, 26.0, 8.0), 2),
        ((0.020, -0.036, 0.503), (0.165, 0.180, 0.176), (14.0, 32.0, -6.0), 2),
        ((0.096, -0.012, 0.484), (0.148, 0.165, 0.152), (14.0, 35.0, -14.0), 2),
        ((0.146, 0.012, 0.448), (0.115, 0.148, 0.124), (12.0, 36.0, -18.0), 2),
        ((0.005, 0.045, 0.488), (0.188, 0.148, 0.132), (18.0, 18.0, 4.0), 2),
    ]
    for ctr, sz, rdeg, m_idx in tufts:
        _add_prism_box(
            bm,
            center=ctr,
            size=sz,
            mat_idx=m_idx,
            rot_euler=(math.radians(rdeg[0]), math.radians(rdeg[1]), math.radians(rdeg[2])),
            taper_top=(0.14, 0.30),
        )

    return _finalize_bmesh_to_object(bm, "HeadMesh", col, mat_list, location=(0.0, 0.0, 0.0), parent=parent)


def _build_glasses(
    col: bpy.types.Collection,
    parent: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Build chunky rounded-panto honey-amber GlassesFrame and clear single-pane GlassesLenses."""
    bm_frame = bmesh.new()
    bm_lens = bmesh.new()

    eye_z = 0.264
    y_back = -0.180
    y_front = -0.195
    r_out = 0.0635
    r_in = 0.0515  # 0.0120m sleeker honey-amber rim thickness for clean eye/brow spacing

    for side in (-1.0, 1.0):
        cx = side * 0.084
        outer_back: list[Vector] = []
        outer_front: list[Vector] = []
        inner_back: list[Vector] = []
        inner_front: list[Vector] = []
        lens_verts: list[Vector] = []

        for i in range(8):
            a = math.pi / 8.0 + (2.0 * math.pi * i) / 8.0
            ca, sa = math.cos(a), math.sin(a)
            z_scale = 0.90 if sa > 0 else 1.04
            ox = cx + r_out * ca
            oz = eye_z + r_out * z_scale * sa
            ix = cx + r_in * ca
            iz = eye_z + r_in * z_scale * sa

            outer_back.append(Vector((ox, y_back, oz)))
            outer_front.append(Vector((ox, y_front, oz)))
            inner_back.append(Vector((ix, y_back, iz)))
            inner_front.append(Vector((ix, y_front, iz)))

            lx = cx + (r_in + 0.001) * ca
            lz = eye_z + (r_in + 0.001) * z_scale * sa
            lens_verts.append(Vector((lx, -0.187, lz)))

        ob_v = [bm_frame.verts.new(p) for p in outer_back]
        of_v = [bm_frame.verts.new(p) for p in outer_front]
        ib_v = [bm_frame.verts.new(p) for p in inner_back]
        if_v = [bm_frame.verts.new(p) for p in inner_front]

        for i in range(8):
            j = (i + 1) % 8
            bm_frame.faces.new((if_v[i], of_v[i], of_v[j], if_v[j]))
            bm_frame.faces.new((ob_v[i], ib_v[i], ib_v[j], ob_v[j]))
            bm_frame.faces.new((ob_v[i], ob_v[j], of_v[j], of_v[i]))
            bm_frame.faces.new((ib_v[j], ib_v[i], if_v[i], if_v[j]))

        # Single-layer front-facing lens polygon (facing -Y) prevents double-wall milky eye haze
        lv = [bm_lens.verts.new(p) for p in reversed(lens_verts)]
        f_lens = bm_lens.faces.new(lv)
        f_lens.material_index = 0
        f_lens.smooth = False

        # Compact flush endpiece lug bridging outer rim cleanly into temple arm
        _add_prism_box(
            bm_frame,
            center=(side * 0.166, -0.187, eye_z + 0.015),
            size=(0.040, 0.012, 0.013),
            mat_idx=0,
        )

        # Slim subdivided temple arm hugging head width flush back over ear crease (zero protrusion)
        temple_pts = [
            (side * 0.184, -0.185, eye_z + 0.015),
            (side * 0.194, -0.120, eye_z + 0.014),
            (side * 0.197, -0.050, eye_z + 0.013),
            (side * 0.197, 0.008, eye_z + 0.010),
            (side * 0.192, 0.046, eye_z - 0.006),
            (side * 0.182, 0.068, eye_z - 0.034),
        ]
        t_rings: list[list[Vector]] = []
        for tx, ty, tz in temple_pts:
            t_rings.append(
                [
                    Vector((tx - 0.0052, ty, tz + 0.0052)),
                    Vector((tx + 0.0052, ty, tz + 0.0052)),
                    Vector((tx + 0.0052, ty, tz - 0.0052)),
                    Vector((tx - 0.0052, ty, tz - 0.0052)),
                ]
            )
        _add_lofted_rings(bm_frame, t_rings, mat_indices=0)

    # Sleek keyhole nose bridge hugging nose bridge cleanly
    _add_prism_box(
        bm_frame,
        center=(0.0, -0.187, eye_z + 0.014),
        size=(0.046, 0.014, 0.017),
        mat_idx=0,
    )

    frame_obj = _finalize_bmesh_to_object(
        bm_frame, "GlassesFrame", col, [mats["glasses_frame"]], location=(0.0, 0.0, 0.0), parent=parent
    )
    # Keep single-sided front lens normal strictly pointing -Y (recalc_face_normals flips open planar sheets)
    for f in bm_lens.faces:
        if f.normal.y > 0:
            f.normal_flip()
        f.smooth = False
    bmesh.ops.triangulate(bm_lens, faces=bm_lens.faces)
    lens_mesh = bpy.data.meshes.new("GlassesLenses")
    bm_lens.to_mesh(lens_mesh)
    bm_lens.free()
    for poly in lens_mesh.polygons:
        poly.use_smooth = False
    lens_mesh.materials.append(mats["glasses_lens"])
    lens_obj = bpy.data.objects.new("GlassesLenses", lens_mesh)
    lens_obj.location = Vector((0.0, 0.0, 0.0))
    col.objects.link(lens_obj)
    lens_obj.parent = parent

    return frame_obj, lens_obj


# ---------------------------------------------------------------------------
# Build Entrypoint & Posed Verification
# ---------------------------------------------------------------------------
def _render_waving_pose_verification(
    asset_objs: list[bpy.types.Object],
    torso_pivot: bpy.types.Object,
    head_pivot: bpy.types.Object,
    arm_right_pivot: bpy.types.Object,
    arm_right_forearm_pivot: bpy.types.Object,
    arm_left_pivot: bpy.types.Object,
    output_dir: Path,
) -> list[str]:
    """Temporarily pose Johan in waving stance, render front & 3/4 checks, then reset cleanly."""
    extra_renders: list[str] = []
    scene = bpy.context.scene

    pivots = [torso_pivot, head_pivot, arm_right_pivot, arm_right_forearm_pivot, arm_left_pivot]
    saved_rots = [(p, p.rotation_mode, p.rotation_euler.copy()) for p in pivots]

    try:
        for p in pivots:
            p.rotation_mode = "XYZ"

        torso_pivot.rotation_euler = (0.0, -0.20, 0.0)
        head_pivot.rotation_euler = (0.0, -0.04, 0.06)
        arm_right_pivot.rotation_euler = (0.0, 1.06, 0.06)
        arm_right_forearm_pivot.rotation_euler = (0.0, 1.54, 0.02)
        arm_left_pivot.rotation_euler = (0.0, -0.12, 0.0)
        bpy.context.view_layer.update()

        clean_meshes = [o for o in asset_objs if o.type == "MESH"]
        bb_min, bb_max = review_studio._compute_world_bbox(clean_meshes)
        center = (bb_min + bb_max) * 0.5
        size = bb_max - bb_min
        radius = max(size.length * 0.5, 0.25)
        dist = radius * 3.1

        col = review_studio._ensure_studio_collection()
        cam_obj, cam_data = review_studio._build_studio_rig(
            col, center, bb_min.z, radius, "#E6E4EC", -1.0
        )
        cam_data.type = "PERSP"

        review_studio._aim_camera(cam_obj, center + Vector((0.0, -dist, 0.0)), center, top_front_sign=-1.0)
        p_front = str(output_dir / "pose_waving_front.png")
        scene.render.filepath = p_front
        bpy.ops.render.render(write_still=True)
        extra_renders.append(p_front)

        review_studio._aim_camera(
            cam_obj,
            center + Vector((dist * 0.60, -dist * 0.72, dist * 0.32)),
            center,
            top_front_sign=-1.0,
        )
        p_34 = str(output_dir / "pose_waving_34.png")
        scene.render.filepath = p_34
        bpy.ops.render.render(write_still=True)
        extra_renders.append(p_34)
    finally:
        for p, mode, rot in saved_rots:
            p.rotation_mode = mode
            p.rotation_euler = rot
        bpy.context.view_layer.update()

    return extra_renders


def build() -> dict[str, object]:
    _clear_scene()
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)

    generate_sweater_texture(SWEATER_TEX_PATH)
    shutil.copy2(SWEATER_TEX_PATH, REVIEW_DIR / "tex_johan_sweater.png")

    col = _get_or_create_collection("JohanAvatar")

    mats = {
        "skin": _make_pbr_material("Mat_Avatar_Skin", "#F2B89B", roughness=0.72, specular=0.25),
        "skin_shaded": _make_pbr_material("Mat_Avatar_SkinShaded", "#DDA082", roughness=0.74, specular=0.20),
        "hair_top": _make_pbr_material("Mat_Avatar_HairTop", "#C48E3D", roughness=0.74, specular=0.22),
        "hair_base": _make_pbr_material("Mat_Avatar_HairBase", "#8E5F24", roughness=0.76, specular=0.20),
        "beard": _make_pbr_material("Mat_Avatar_Beard", "#C87942", roughness=0.74, specular=0.22),
        "brow": _make_pbr_material("Mat_Avatar_Brow", "#A67232", roughness=0.75, specular=0.20),
        "eye": _make_pbr_material("Mat_Avatar_Eye", "#1F4B7A", roughness=0.34, specular=0.38),
        "teeth": _make_pbr_material("Mat_Avatar_Teeth", "#F7F3EC", roughness=0.45, specular=0.30),
        "mouth_inner": _make_pbr_material("Mat_Avatar_MouthInner", "#A8444A", roughness=0.72, specular=0.20),
        "glasses_frame": _make_pbr_material("Mat_Avatar_GlassesFrame", "#D49540", roughness=0.23, specular=0.58),
        "glasses_lens": _make_pbr_material(
            "Mat_Avatar_GlassesLens", "#FFF7E8", roughness=0.12, specular=0.02, alpha=0.12
        ),
        "sweater": _make_sweater_material("Mat_Avatar_Sweater", SWEATER_TEX_PATH),
        "pants": _make_pbr_material("Mat_Avatar_Pants", "#3C3D57", roughness=0.78, specular=0.15),
        "pants_cuff": _make_pbr_material("Mat_Avatar_PantsCuff", "#4E506E", roughness=0.78, specular=0.15),
        "sneaker": _make_pbr_material("Mat_Avatar_Sneaker", "#EFECE4", roughness=0.68, specular=0.25),
        "sneaker_trim": _make_pbr_material("Mat_Avatar_SneakerTrim", "#CFC8BC", roughness=0.70, specular=0.22),
    }

    avatar_root = _create_empty("AvatarRoot", col, (0.0, 0.0, 0.0))
    legs_lower = _build_legs_lower(col, avatar_root, mats)

    torso_pivot = _create_empty("TorsoPivot", col, TORSO_PIVOT_BL, parent=avatar_root)
    torso_sweater = _build_torso_sweater(col, torso_pivot, mats)

    head_pivot = _create_empty("HeadPivot", col, HEAD_PIVOT_LOCAL_BL, parent=torso_pivot)
    head_mesh = _build_head_mesh(col, head_pivot, mats)
    glasses_frame, glasses_lenses = _build_glasses(col, head_pivot, mats)

    arm_right_pivot = _create_empty("ArmRightPivot", col, ARM_RIGHT_PIVOT_LOCAL_BL, parent=torso_pivot)
    arm_right_upper = _build_arm_upper("ArmRightUpper", -1.0, col, arm_right_pivot, mats)
    arm_right_forearm_pivot = _create_empty(
        "ArmRightForearmPivot", col, FOREARM_PIVOT_LOCAL_BL, parent=arm_right_pivot
    )
    arm_right_forearm = _build_arm_forearm("ArmRightForearm", -1.0, col, arm_right_forearm_pivot, mats)

    arm_left_pivot = _create_empty("ArmLeftPivot", col, ARM_LEFT_PIVOT_LOCAL_BL, parent=torso_pivot)
    arm_left_upper = _build_arm_upper("ArmLeftUpper", 1.0, col, arm_left_pivot, mats)
    arm_left_forearm_pivot = _create_empty(
        "ArmLeftForearmPivot", col, FOREARM_PIVOT_LOCAL_BL, parent=arm_left_pivot
    )
    arm_left_forearm = _build_arm_forearm("ArmLeftForearm", 1.0, col, arm_left_forearm_pivot, mats)

    asset_objs = [
        avatar_root,
        legs_lower,
        torso_pivot,
        torso_sweater,
        head_pivot,
        head_mesh,
        glasses_frame,
        glasses_lenses,
        arm_right_pivot,
        arm_right_upper,
        arm_right_forearm_pivot,
        arm_right_forearm,
        arm_left_pivot,
        arm_left_upper,
        arm_left_forearm_pivot,
        arm_left_forearm,
    ]

    bpy.ops.object.select_all(action="DESELECT")
    for obj in asset_objs:
        obj.rotation_mode = "XYZ"
        obj.rotation_euler = (0.0, 0.0, 0.0)
        obj.scale = (1.0, 1.0, 1.0)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = avatar_root
    bpy.context.view_layer.update()

    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))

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

    rendered = review_studio.render_asset_turntable(
        asset_objects=asset_objs,
        output_dir=str(REVIEW_DIR),
        forward_axis="-Y",
        hero_pitch_deg=3.0,
        hero_azimuth_deg=0.0,
        resolution=512,
        samples=32,
        backdrop_hex="#E6E4EC",
        contact_sheet=True,
    )

    rendered.extend(
        _render_waving_pose_verification(
            asset_objs=asset_objs,
            torso_pivot=torso_pivot,
            head_pivot=head_pivot,
            arm_right_pivot=arm_right_pivot,
            arm_right_forearm_pivot=arm_right_forearm_pivot,
            arm_left_pivot=arm_left_pivot,
            output_dir=REVIEW_DIR,
        )
    )

    warnings_list: list[str] = []
    pre_manifest = inspect_glb.inspect_glb(str(EXPORT_PATH))

    missing_nodes = [n for n in REQUIRED_NODE_NAMES if n not in pre_manifest.get("nodes", [])]
    if missing_nodes:
        warnings_list.append(f"Missing required hierarchical pivot nodes: {missing_nodes}")

    if pre_manifest["total_triangles"] > 2600:
        warnings_list.append(f"total_triangles {pre_manifest['total_triangles']} exceeds hard cap 2600")
    if pre_manifest["glb_bytes"] > 180000:
        warnings_list.append(f"glb_bytes {pre_manifest['glb_bytes']} exceeds 180000 bytes")

    bounds = pre_manifest.get("bounds_yup") or {}
    bmin = bounds.get("min", [0, -1, 0])
    bmax = bounds.get("max", [0, 0, 0])
    if abs(bmin[1]) > 0.005:
        warnings_list.append(f"Bottom Y bounds {bmin[1]} not flush at 0.0")
    if bmax[1] < 1.38 or bmax[1] > 1.46:
        warnings_list.append(f"Standing height {bmax[1]} outside 1.38-1.46m ~1:3.5 target")

    manifest = inspect_glb.write_export_manifest(
        str(EXPORT_PATH),
        str(REVIEW_DIR / "export_manifest.json"),
        extra={
            "asset_id": ASSET_ID,
            "forward_axis_three": "+Z",
            "pivot_nodes_verified": len(missing_nodes) == 0,
            "named_nodes": pre_manifest.get("nodes", []),
            "warnings": warnings_list,
        },
    )

    return {
        "blend_path": str(BLEND_PATH),
        "export_path": str(EXPORT_PATH),
        "manifest_path": str(REVIEW_DIR / "export_manifest.json"),
        "total_triangles": manifest["total_triangles"],
        "glb_bytes": manifest["glb_bytes"],
        "named_nodes": manifest.get("named_nodes", []),
        "bounds_yup": manifest["bounds_yup"],
        "mesh_quality": manifest["mesh_quality"],
        "warnings": manifest["warnings"],
        "render_files": rendered,
    }


if __name__ == "__main__":
    result = build()
    print("BUILD_RESULT:", result)
