"""Deterministic Blender build script for Hero asset `secrets_guardian`.

Builds the low-poly articulated void creature in Blender (-Y forward -> Three.js +Z),
packs pixel-art eye & shadowed tooth textures, verifies zero mesh self-intersection
via BVHTree at both closed (0 deg) and open (-24/+36 deg) poses, exports closed-jaw
rest pose to `public/assets/models/secrets_guardian.glb`, writes `export_manifest.json`,
renders the open-jaw Cycles CPU studio turntable, and renders the 3 dark-void
verification frames (`void_eyes_only.png`, `void_mouth_open.png`, `void_eyes_blink.png`).

Usage:
    blender --background --python /home/lindell/DevZone/lindell_me_3d/assets_src/secrets_guardian/build.py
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
from mathutils import Vector
from mathutils.bvhtree import BVHTree

REPO_ROOT = Path(__file__).resolve().parents[2]
ASSET_ID = "secrets_guardian"
SRC_DIR = Path(__file__).resolve().parent
BLEND_PATH = SRC_DIR / f"{ASSET_ID}.blend"
EXPORT_PATH = REPO_ROOT / "public" / "assets" / "models" / f"{ASSET_ID}.glb"
REVIEW_DIR = Path(
    os.environ.get(
        "GUARDIAN_REVIEW_DIR",
        str(
            REPO_ROOT
            / ".oneshot"
            / "features"
            / "001_tmp_secrets_trap"
            / "reviews"
            / "assets"
            / ASSET_ID
            / "rev_step_01"
            / "iter_1"
        ),
    )
)

SKILL_SCRIPTS = Path("/home/lindell/.gemini/config/skills/iterate-three/scripts")
if str(SKILL_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SKILL_SCRIPTS))

import inspect_glb  # noqa: E402
import review_studio  # noqa: E402

# ---------------------------------------------------------------------------
# Coordinate & Pivot Constants (Blender Z-up, -Y forward -> Three.js Y-up, +Z)
# ---------------------------------------------------------------------------
JAW_PIVOT_BL = Vector((0.0, 0.35, -0.02))  # Three.js (0.0, -0.02, -0.35)
EYE_LEFT_POS_BL = Vector((-0.34, -0.26, 0.34))
EYE_RIGHT_POS_BL = Vector((0.34, -0.26, 0.34))
EYELID_UPPER_LEFT_PIVOT_BL = Vector((-0.34, -0.295, 0.525))
EYELID_UPPER_RIGHT_PIVOT_BL = Vector((0.34, -0.295, 0.525))
EYELID_LOWER_LEFT_PIVOT_BL = Vector((-0.34, -0.295, 0.165))
EYELID_LOWER_RIGHT_PIVOT_BL = Vector((0.34, -0.295, 0.165))
THROAT_PIVOT_BL = Vector((0.0, 0.25, -0.18))

UPPER_JAW_OPEN_DEG = -24.0
LOWER_JAW_OPEN_DEG = 36.0


def _bl_to_three_list(v: Vector) -> list[float]:
    return [round(float(v.x), 4), round(float(v.z), 4), round(float(-v.y), 4)]


# ---------------------------------------------------------------------------
# Pure-Python sRGB PNG Writer (exact pixel values without color-mgmt drift)
# ---------------------------------------------------------------------------
def _hex_to_rgb_bytes(hex_str: str) -> tuple[int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _lerp_rgb(
    c0: tuple[int, int, int], c1: tuple[int, int, int], t: float
) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        int(round(c0[0] + (c1[0] - c0[0]) * t)),
        int(round(c0[1] + (c1[1] - c0[1]) * t)),
        int(round(c0[2] + (c1[2] - c0[2]) * t)),
    )


def _write_rgba_png(
    path: Path, width: int, height: int, pixels_top_down: list[tuple[int, int, int, int]]
) -> None:
    """Write an uncompressed-filter RGBA PNG with exact byte values."""
    raw_rows = bytearray()
    for y in range(height):
        raw_rows.append(0)
        row_start = y * width
        for x in range(width):
            r, g, b, a = pixels_top_down[row_start + x]
            raw_rows.extend((r, g, b, a))

    def chunk(tag: bytes, payload: bytes) -> bytes:
        return (
            struct.pack(">I", len(payload))
            + tag
            + payload
            + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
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


def generate_eye_texture(out_path: Path) -> None:
    """Generate crisp 32x32 stepped pixel-art amber-orange-crimson eye texture.

    Tightens the #FFAA2B amber halo tightly around the 5x5 pupil and broadens the
    fiery-orange #FF5E2B and blood-red #FF2A4B / #B81835 outer bands so Cycles
    renders match hero_mockup.png and swallow_climax_mockup.png cleanly.
    """
    w, h = 32, 32
    c_pupil = _hex_to_rgb_bytes("#05020A")
    c_core_amber = _hex_to_rgb_bytes("#FFAA2B")
    c_amber_orange = _hex_to_rgb_bytes("#FF7E22")
    c_orange = _hex_to_rgb_bytes("#FF5E2B")
    c_red = _hex_to_rgb_bytes("#FF2A4B")
    c_crimson = _hex_to_rgb_bytes("#B81835")

    pixels: list[tuple[int, int, int, int]] = []
    cx, cy = 15.5, 16.5
    for y in range(h):
        for x in range(w):
            if 13 <= x < 18 and 14 <= y < 19:
                rgb = c_pupil
            else:
                edge_dist = min(x, w - 1 - x, y, h - 1 - y)
                dx = abs(x - cx)
                dy = abs(y - cy)
                rad = max(dx, dy) + 0.18 * min(dx, dy)
                if edge_dist <= 1 or rad >= 15.0:
                    rgb = c_crimson
                elif edge_dist <= 3 or rad >= 12.2:
                    rgb = c_red
                elif rad >= 8.2:
                    rgb = c_orange
                elif rad >= 5.6:
                    rgb = c_amber_orange
                else:
                    rgb = c_core_amber
            pixels.append((rgb[0], rgb[1], rgb[2], 255))
    _write_rgba_png(out_path, w, h, pixels)


def generate_tooth_texture(out_path: Path) -> None:
    """Generate 64x64 shadowed ash-lavender tooth gradient texture."""
    w, h = 64, 64
    c_void = _hex_to_rgb_bytes("#05020A")
    c_plum_dark = _hex_to_rgb_bytes("#28182E")
    c_plum_mid = _hex_to_rgb_bytes("#4E3A4D")
    c_tip_front = _hex_to_rgb_bytes("#B8ACBE")
    c_tip_corner = _hex_to_rgb_bytes("#5E4F66")
    c_tip_far = _hex_to_rgb_bytes("#24192B")

    pixels: list[tuple[int, int, int, int]] = []
    for y in range(h):
        v_raw = 1.0 - (y / (h - 1))
        v = math.floor(v_raw * 16.0) / 15.0
        v = max(0.0, min(1.0, v))
        for x in range(w):
            u_raw = x / (w - 1)
            u = math.floor(u_raw * 16.0) / 15.0
            u = max(0.0, min(1.0, u))

            if v < 0.14:
                base_col = _lerp_rgb(c_void, c_plum_dark, v / 0.14)
            elif v < 0.36:
                base_col = _lerp_rgb(c_plum_dark, c_plum_mid, (v - 0.14) / 0.22)
            elif v < 0.68:
                base_col = _lerp_rgb(
                    c_plum_mid, _lerp_rgb(c_plum_mid, c_tip_front, 0.72), (v - 0.36) / 0.32
                )
            else:
                base_col = _lerp_rgb(
                    _lerp_rgb(c_plum_mid, c_tip_front, 0.72), c_tip_front, (v - 0.68) / 0.32
                )

            if u < 0.55:
                corner_target = c_tip_corner
                t_u = (u / 0.55) * 0.55
            else:
                corner_target = c_tip_far
                t_u = 0.55 + ((u - 0.55) / 0.45) * 0.45

            dark_cap = _lerp_rgb(c_void, corner_target, v ** 1.15)
            rgb = _lerp_rgb(base_col, dark_cap, t_u)
            pixels.append((rgb[0], rgb[1], rgb[2], 255))
    _write_rgba_png(out_path, w, h, pixels)


# ---------------------------------------------------------------------------
# Material Helpers
# ---------------------------------------------------------------------------
def _make_matte_material(
    name: str,
    hex_color: str,
    roughness: float = 0.96,
    metallic: float = 0.0,
    specular: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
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
        elif "Specular" in bsdf.inputs:
            bsdf.inputs["Specular"].default_value = specular
        if emission_hex is not None and emission_strength > 0.0:
            em = review_studio.srgb_hex_to_linear(emission_hex)
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = em
            elif "Emission" in bsdf.inputs:
                bsdf.inputs["Emission"].default_value = em
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def _make_textured_material(
    name: str,
    img_path: Path,
    interpolation: str = "Closest",
    roughness: float = 0.85,
    specular: float = 0.05,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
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
    tex_node.interpolation = interpolation
    tex_node.extension = "EXTEND"
    tex_node.location = (-320, 200)

    if bsdf is not None:
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = 0.0
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        elif "Specular" in bsdf.inputs:
            bsdf.inputs["Specular"].default_value = specular
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        if emission_strength > 0.0:
            if "Emission Color" in bsdf.inputs:
                nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission Color"])
            elif "Emission" in bsdf.inputs:
                nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission"])
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


# ---------------------------------------------------------------------------
# Geometry Builders
# ---------------------------------------------------------------------------
def _finalize_object(
    name: str,
    bm: bmesh.types.BMesh,
    collection: bpy.types.Collection,
    materials: list[bpy.types.Material],
    world_pivot: Vector,
) -> bpy.types.Object:
    """Triangulate & convert local-space BMesh to a strictly flat-shaded Object."""
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for mat in materials:
        mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = False

    obj = bpy.data.objects.new(name, mesh)
    obj.rotation_mode = "XYZ"
    obj.location = world_pivot
    collection.objects.link(obj)
    return obj


def _add_box_local(
    bm: bmesh.types.BMesh,
    uv_layer: bmesh.types.BMLayerItem | None,
    center: Vector,
    size: Vector,
    mat_idx: int,
) -> None:
    hx, hy, hz = size.x * 0.5, size.y * 0.5, size.z * 0.5
    cx, cy, cz = center.x, center.y, center.z
    verts = [
        bm.verts.new((cx - hx, cy - hy, cz - hz)),
        bm.verts.new((cx + hx, cy - hy, cz - hz)),
        bm.verts.new((cx + hx, cy + hy, cz - hz)),
        bm.verts.new((cx - hx, cy + hy, cz - hz)),
        bm.verts.new((cx - hx, cy - hy, cz + hz)),
        bm.verts.new((cx + hx, cy - hy, cz + hz)),
        bm.verts.new((cx + hx, cy + hy, cz + hz)),
        bm.verts.new((cx - hx, cy + hy, cz + hz)),
    ]
    faces_idx = [
        (0, 1, 5, 4),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
        (1, 2, 6, 5),
        (4, 5, 6, 7),
        (3, 2, 1, 0),
    ]
    for idxs in faces_idx:
        f = bm.faces.new([verts[i] for i in idxs])
        f.material_index = mat_idx
        if uv_layer is not None:
            for loop in f.loops:
                loop[uv_layer].uv = (0.0, 0.0)


def _build_eye(
    name: str,
    side_sign: float,
    world_pos: Vector,
    collection: bpy.types.Collection,
    mat_eye: bpy.types.Material,
    mat_shell: bpy.types.Material,
) -> bpy.types.Object:
    """Build solid eye block + rear cranium bridge connecting left/right eye housings cleanly."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    hw = 0.14   # 0.28 m wide
    hh = 0.12   # 0.24 m tall
    hd_front = -0.015
    hd_back = 0.64   # extends cleanly to Y_world = +0.38 matching rear cranium/throat housing

    v_flb = bm.verts.new((-hw, hd_front, -hh))
    v_frb = bm.verts.new((hw, hd_front, -hh))
    v_frt = bm.verts.new((hw, hd_front, hh))
    v_flt = bm.verts.new((-hw, hd_front, hh))

    v_blb = bm.verts.new((-hw, hd_back, -hh))
    v_brb = bm.verts.new((hw, hd_back, -hh))
    v_brt = bm.verts.new((hw, hd_back, hh))
    v_blt = bm.verts.new((-hw, hd_back, hh))

    # Front (-Y) glowing face -> material_index = 0 (Mat_Guardian_Eye)
    f_front = bm.faces.new((v_flb, v_frb, v_frt, v_flt))
    f_front.material_index = 0
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(f_front.loops, uvs):
        loop[uv_layer].uv = uv

    # Dark casing faces -> material_index = 1 (Mat_Guardian_Shell)
    dark_faces = [
        bm.faces.new((v_brb, v_blb, v_blt, v_brt)),
        bm.faces.new((v_blb, v_flb, v_flt, v_blt)),
        bm.faces.new((v_frb, v_brb, v_brt, v_frt)),
        bm.faces.new((v_flt, v_frt, v_brt, v_blt)),
        bm.faces.new((v_blb, v_brb, v_frb, v_flb)),
    ]
    for f in dark_faces:
        f.material_index = 1
        for loop in f.loops:
            loop[uv_layer].uv = (0.0, 0.0)

    # Central nose/cranium bridge between eyes (only behind Y_world >= -0.15 so front stays crisp,
    # and Z_world >= +0.18 above UpperJaw open -24 deg sweep!)
    # Left eye center X=-0.34 -> inner bridge spans local X [+0.141, +0.339] (world [-0.199, -0.001])
    # Right eye center X=+0.34 -> inner bridge spans local X [-0.339, -0.141] (world [+0.001, +0.199])
    bridge_center_x = -side_sign * 0.240  # inward toward X=0
    _add_box_local(
        bm,
        uv_layer,
        center=Vector((bridge_center_x, 0.375, -0.02)),  # world Y=+0.115 (from -0.15 to +0.38), Z=+0.20..+0.44
        size=Vector((0.198, 0.53, 0.24)),
        mat_idx=1,
    )

    # Rear dark cranium pedestal bridging eye socket cleanly down toward ThroatAbyss (Y_world >= +0.14)
    # Stops at Z_world = +0.068 (above ThroatAbyss Z_max = +0.055) to guarantee 0 triangle overlap.
    _add_box_local(
        bm,
        uv_layer,
        center=Vector((0.0, 0.52, -0.171)),  # world Y=+0.14..+0.38, Z=+0.069..+0.269
        size=Vector((hw * 1.98, 0.24, 0.20)),
        mat_idx=1,
    )

    return _finalize_object(name, bm, collection, [mat_eye, mat_shell], world_pos)


def _build_upper_eyelid(
    name: str,
    side_sign: float,
    world_pivot: Vector,
    collection: bpy.types.Collection,
    mat_shell: bpy.types.Material,
) -> bpy.types.Object:
    """Build sleek low-profile inward-slanted upper brow shutter (Z_max <= +0.525).

    Local Z=0 sits at outer top mount edge (Z_world = +0.525) so scaling scale.z
    by 2.6x during blink sweeps the bottom edge down across the eye with zero top leak.
    """
    bm = bmesh.new()
    y_f = -0.055
    y_b = 0.013

    x_out = side_sign * 0.175
    x_in = -side_sign * 0.195

    # Sleek low-profile brow silhouette matching secrets_guardian.png (Z_world: +0.525 outer -> +0.503 inner)
    z_top_out = 0.000
    z_top_in = -0.022

    # Bottom edge slopes ~19 deg inward (Z_world: +0.467 outer -> +0.360 inner)
    z_bot_out = -0.058
    z_bot_in = -0.165

    if side_sign < 0:
        xl, xr = x_out, x_in
        ztl, ztr = z_top_out, z_top_in
        zbl, zbr = z_bot_out, z_bot_in
    else:
        xl, xr = x_in, x_out
        ztl, ztr = z_top_in, z_top_out
        zbl, zbr = z_bot_in, z_bot_out

    v_flb = bm.verts.new((xl, y_f, zbl))
    v_frb = bm.verts.new((xr, y_f, zbr))
    v_frt = bm.verts.new((xr, y_f, ztr))
    v_flt = bm.verts.new((xl, y_f, ztl))

    v_blb = bm.verts.new((xl, y_b, zbl))
    v_brb = bm.verts.new((xr, y_b, zbr))
    v_brt = bm.verts.new((xr, y_b, ztr))
    v_blt = bm.verts.new((xl, y_b, ztl))

    bm.faces.new((v_flb, v_frb, v_frt, v_flt))
    bm.faces.new((v_brb, v_blb, v_blt, v_brt))
    bm.faces.new((v_blb, v_flb, v_flt, v_blt))
    bm.faces.new((v_frb, v_brb, v_brt, v_frt))
    bm.faces.new((v_flt, v_frt, v_brt, v_blt))
    bm.faces.new((v_blb, v_brb, v_frb, v_flb))

    return _finalize_object(name, bm, collection, [mat_shell], world_pivot)


def _build_lower_eyelid(
    name: str,
    world_pivot: Vector,
    collection: bpy.types.Collection,
    mat_shell: bpy.types.Material,
) -> bpy.types.Object:
    """Build lower blink shutter resting below bottom edge of eye (Z_world <= +0.215).

    Local Z=0 sits at bottom edge (Z_world = +0.165, well clear above open UpperJaw)
    so scaling scale.z by 4.6x during blink sweeps top edge to +0.395 across upper lid.
    """
    bm = bmesh.new()
    hw = 0.185
    y_f = -0.052
    y_b = 0.013
    zt = 0.050
    zb = 0.000

    v_flb = bm.verts.new((-hw, y_f, zb))
    v_frb = bm.verts.new((hw, y_f, zb))
    v_frt = bm.verts.new((hw, y_f, zt))
    v_flt = bm.verts.new((-hw, y_f, zt))

    v_blb = bm.verts.new((-hw, y_b, zb))
    v_brb = bm.verts.new((hw, y_b, zb))
    v_brt = bm.verts.new((hw, y_b, zt))
    v_blt = bm.verts.new((-hw, y_b, zt))

    bm.faces.new((v_flb, v_frb, v_frt, v_flt))
    bm.faces.new((v_brb, v_blb, v_blt, v_brt))
    bm.faces.new((v_blb, v_flb, v_flt, v_blt))
    bm.faces.new((v_frb, v_brb, v_brt, v_frt))
    bm.faces.new((v_flt, v_frt, v_brt, v_blt))
    bm.faces.new((v_blb, v_brb, v_frb, v_flb))

    return _finalize_object(name, bm, collection, [mat_shell], world_pivot)


def _sweep_horseshoe_arch(
    bm: bmesh.types.BMesh,
    uv_layer: bmesh.types.BMLayerItem,
    stations: list[tuple[Vector, Vector, float, float]],
    profile_pts: list[tuple[float, float]],
    face_mats: list[int],
) -> None:
    rings: list[list[bmesh.types.BMVert]] = []
    for pos, out_dir, w_scale, z_off in stations:
        ring: list[bmesh.types.BMVert] = []
        for out_d, z_val in profile_pts:
            p = Vector((
                pos.x + out_dir.x * out_d * w_scale,
                pos.y + out_dir.y * out_d * w_scale,
                z_val + z_off,
            ))
            ring.append(bm.verts.new(p))
        rings.append(ring)

    n_prof = len(profile_pts)
    for s_idx in range(len(rings) - 1):
        r0 = rings[s_idx]
        r1 = rings[s_idx + 1]
        for i in range(n_prof):
            ni = (i + 1) % n_prof
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = face_mats[i]
            for loop in f.loops:
                loop[uv_layer].uv = (0.0, 0.0)

    f_start = bm.faces.new(list(reversed(rings[0])))
    f_start.material_index = 0
    for loop in f_start.loops:
        loop[uv_layer].uv = (0.0, 0.0)

    f_end = bm.faces.new(rings[-1])
    f_end.material_index = 0
    for loop in f_end.loops:
        loop[uv_layer].uv = (0.0, 0.0)


def _add_pyramid_tooth(
    bm: bmesh.types.BMesh,
    uv_layer: bmesh.types.BMLayerItem,
    base_center: Vector,
    outward_dir: Vector,
    tip_dir: Vector,
    half_width: float,
    half_depth: float,
    length: float,
    u_coord: float,
    mat_idx: int,
) -> None:
    """Create a crisp 4-sided low-poly diamond/pyramid wedge tooth with UVs [root->tip]."""
    fwd = Vector((outward_dir.x, outward_dir.y, 0.0)).normalized()
    side = Vector((-fwd.y, fwd.x, 0.0)).normalized()
    up_tip = tip_dir.normalized()

    root = base_center - up_tip * 0.018
    tip = base_center + up_tip * length

    v_l = bm.verts.new(root - side * half_width)
    v_r = bm.verts.new(root + side * half_width)
    v_f = bm.verts.new(root + fwd * half_depth)
    v_b = bm.verts.new(root - fwd * half_depth)
    v_tip = bm.verts.new(tip)

    u_front = max(0.02, min(0.95, u_coord))
    u_back = max(0.02, min(0.98, u_coord + 0.14))

    side_defs = [
        ((v_l, v_f, v_tip), u_front),
        ((v_f, v_r, v_tip), u_front),
        ((v_r, v_b, v_tip), u_back),
        ((v_b, v_l, v_tip), u_back),
    ]
    for verts, u_val in side_defs:
        f = bm.faces.new(verts)
        f.material_index = mat_idx
        f.loops[0][uv_layer].uv = (u_val, 0.08)
        f.loops[1][uv_layer].uv = (u_val, 0.08)
        f.loops[2][uv_layer].uv = (u_val, 0.96)

    f_cap = bm.faces.new((v_l, v_b, v_r, v_f))
    f_cap.material_index = mat_idx
    for loop in f_cap.loops:
        loop[uv_layer].uv = (u_back, 0.04)


def _add_hex_bolt_x(
    bm: bmesh.types.BMesh,
    uv_layer: bmesh.types.BMLayerItem,
    center: Vector,
    radius: float,
    x_width: float,
    mat_idx: int,
) -> None:
    x0 = center.x - x_width * 0.5
    x1 = center.x + x_width * 0.5
    ring0 = []
    ring1 = []
    for k in range(6):
        ang = k * math.pi / 3.0
        dy = math.cos(ang) * radius
        dz = math.sin(ang) * radius
        ring0.append(bm.verts.new((x0, center.y + dy, center.z + dz)))
        ring1.append(bm.verts.new((x1, center.y + dy, center.z + dz)))
    for k in range(6):
        nk = (k + 1) % 6
        f = bm.faces.new((ring0[k], ring0[nk], ring1[nk], ring1[k]))
        f.material_index = mat_idx
        for loop in f.loops:
            loop[uv_layer].uv = (0.0, 0.0)
    for cap in (list(reversed(ring0)), ring1):
        f = bm.faces.new(cap)
        f.material_index = mat_idx
        for loop in f.loops:
            loop[uv_layer].uv = (0.0, 0.0)


def _build_upper_jaw(
    collection: bpy.types.Collection,
    mat_shell: bpy.types.Material,
    mat_teeth: bpy.types.Material,
    mat_throat_dark: bpy.types.Material,
) -> bpy.types.Object:
    """Build wide flared horseshoe UpperJaw with 10 overhanging fangs and clean 0 deg clearance."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    p = JAW_PIVOT_BL  # (0, +0.35, -0.02)

    def to_loc(v: Vector) -> Vector:
        return v - p

    # Flared wider than eyes (+/-0.48) with mid-stations on front & rear to keep all triangle aspect <= 7
    stations_world = [
        (Vector((-0.60, 0.28, 0.0)), Vector((-1.0, 0.0, 0.0)), 0.90, 0.03),
        (Vector((-0.61, 0.10, 0.0)), Vector((-1.0, 0.0, 0.0)), 0.96, 0.02),
        (Vector((-0.61, -0.08, 0.0)), Vector((-1.0, 0.0, 0.0)), 1.00, 0.01),
        (Vector((-0.51, -0.35, 0.0)), Vector((-0.66, -0.75, 0.0)).normalized(), 1.00, 0.00),
        (Vector((-0.26, -0.47, 0.0)), Vector((-0.22, -0.975, 0.0)).normalized(), 1.00, 0.00),
        (Vector((0.00, -0.49, 0.0)), Vector((0.0, -1.0, 0.0)), 1.00, 0.00),
        (Vector((0.26, -0.47, 0.0)), Vector((0.22, -0.975, 0.0)).normalized(), 1.00, 0.00),
        (Vector((0.51, -0.35, 0.0)), Vector((0.66, -0.75, 0.0)).normalized(), 1.00, 0.00),
        (Vector((0.61, -0.08, 0.0)), Vector((1.0, 0.0, 0.0)), 1.00, 0.01),
        (Vector((0.61, 0.10, 0.0)), Vector((1.0, 0.0, 0.0)), 0.96, 0.02),
        (Vector((0.60, 0.28, 0.0)), Vector((1.0, 0.0, 0.0)), 0.90, 0.03),
    ]
    stations_loc = [(to_loc(pos), n, ws, zo) for pos, n, ws, zo in stations_world]

    # Inner ceiling at Z_w = -0.175 (still >= 1.2 cm above LowerJaw teeth <= -0.187!)
    # Gives 3.5 cm inner wall thickness so aspect ratio stays <= 8 everywhere!
    profile_pts = [
        (-0.07, -0.172 - p.z),  # 0: inner roof edge (leaves X=+/-0.54 clear for LowerJaw hinge arms)
        (-0.04, -0.245 - p.z),  # 1: inner gum rim (offset inward to avoid nearly-collinear end-cap sliver)
        (0.04, -0.245 - p.z),   # 2: bottom outer lip
        (0.08, -0.190 - p.z),   # 3: front outer snout bevel
        (0.03, -0.140 - p.z),   # 4: upper snout crest
        (-0.07, -0.140 - p.z),  # 5: inner top deck
    ]
    face_mats = [2, 2, 0, 0, 0, 2]
    _sweep_horseshoe_arch(bm, uv_layer, stations_loc, profile_pts, face_mats)

    # Upper roof plate bridging across the U-arch interior (front extends cleanly into inner arch rim -> zero TOP slit)
    roof_rows = [
        [(-0.52, 0.28, -0.105), (-0.17, 0.28, -0.105), (0.17, 0.28, -0.105), (0.52, 0.28, -0.105)],
        [(-0.52, 0.02, -0.122), (-0.18, 0.02, -0.122), (0.18, 0.02, -0.122), (0.52, 0.02, -0.122)],
        [(-0.52, -0.22, -0.135), (-0.22, -0.42, -0.138), (0.22, -0.42, -0.138), (0.52, -0.22, -0.135)],
    ]
    r_top = [[bm.verts.new(to_loc(Vector(pt))) for pt in row] for row in roof_rows]
    r_bot = [[bm.verts.new(to_loc(Vector((pt[0], pt[1], pt[2] - 0.026)))) for pt in row] for row in roof_rows]

    for r_idx in range(2):
        for k in range(3):
            ft = bm.faces.new((r_top[r_idx][k], r_top[r_idx][k + 1], r_top[r_idx + 1][k + 1], r_top[r_idx + 1][k]))
            ft.material_index = 0
            fb = bm.faces.new((r_bot[r_idx + 1][k], r_bot[r_idx + 1][k + 1], r_bot[r_idx][k + 1], r_bot[r_idx][k]))
            fb.material_index = 2
            for f in (ft, fb):
                for l in f.loops:
                    l[uv_layer].uv = (0.0, 0.0)
        for f in (
            bm.faces.new((r_top[r_idx][0], r_top[r_idx + 1][0], r_bot[r_idx + 1][0], r_bot[r_idx][0])),
            bm.faces.new((r_top[r_idx + 1][3], r_top[r_idx][3], r_bot[r_idx][3], r_bot[r_idx + 1][3])),
        ):
            f.material_index = 0
            for l in f.loops:
                l[uv_layer].uv = (0.0, 0.0)
    for k in range(3):
        f_back = bm.faces.new((r_top[0][k + 1], r_top[0][k], r_bot[0][k], r_bot[0][k + 1]))
        f_back.material_index = 0
        f_front = bm.faces.new((r_top[2][k], r_top[2][k + 1], r_bot[2][k + 1], r_bot[2][k]))
        f_front.material_index = 0
        for f in (f_back, f_front):
            for l in f.loops:
                l[uv_layer].uv = (0.0, 0.0)

    # Rear hinge cheek straps + hex bolts (at X = +/-0.66 -> width 1.35 m)
    for side in (-1.0, 1.0):
        _add_box_local(
            bm,
            uv_layer,
            center=Vector((side * 0.655, -0.04, -0.02)),
            size=Vector((0.045, 0.24, 0.14)),
            mat_idx=0,
        )
        _add_hex_bolt_x(
            bm,
            uv_layer,
            center=Vector((side * 0.685, 0.0, 0.0)),
            radius=0.055,
            x_width=0.04,
            mat_idx=0,
        )

    # 10 Symmetric Tapered Upper Fangs
    # Placed at Y = -0.478..-0.495 (well in front of LowerJaw outer wall Y = -0.39 -> zero graze/clip!)
    # Rake slightly backward (+Y in closed 0 deg) so at -24 deg open they point straight downward!
    tooth_specs = [
        (0.105, -0.485, Vector((0.06, -1.0, 0.0)), 0.155, 0.052, 0.034, 0.04),
        (0.270, -0.468, Vector((0.24, -0.97, 0.0)), 0.172, 0.056, 0.036, 0.10),
        (0.435, -0.372, Vector((0.62, -0.78, 0.0)), 0.138, 0.046, 0.032, 0.34),
        (0.555, -0.220, Vector((0.92, -0.38, 0.0)), 0.118, 0.038, 0.028, 0.62),
        (0.600, -0.060, Vector((1.00, -0.05, 0.0)), 0.098, 0.034, 0.024, 0.86),
    ]
    for x_abs, y_w, out_d, length, hw, hd, u_c in tooth_specs:
        for side in (-1.0, 1.0):
            base_w = Vector((side * x_abs, y_w, -0.235))
            od = Vector((side * out_d.x, out_d.y, 0.0)).normalized()
            _add_pyramid_tooth(
                bm,
                uv_layer,
                base_center=to_loc(base_w),
                outward_dir=od,
                tip_dir=Vector((0.0, 0.24, -0.97)),
                half_width=hw,
                half_depth=hd,
                length=length,
                u_coord=u_c,
                mat_idx=1,
            )

    return _finalize_object("UpperJaw", bm, collection, [mat_shell, mat_teeth, mat_throat_dark], p)


def _build_lower_jaw(
    collection: bpy.types.Collection,
    mat_shell: bpy.types.Material,
    mat_teeth: bpy.types.Material,
    mat_throat_dark: bpy.types.Material,
) -> bpy.types.Object:
    """Build flared horseshoe LowerJaw with tall upward-pointing fangs & clean 0 deg clearance."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    p = JAW_PIVOT_BL  # (0, +0.35, -0.02)

    def to_loc(v: Vector) -> Vector:
        return v - p

    # Rear stations end at Y=+0.08 (so at +36 deg open, rear swings to Y' <= +0.30 < ThroatAbyss Y=+0.385!)
    stations_world = [
        (Vector((-0.50, 0.08, 0.0)), Vector((-1.0, 0.0, 0.0)), 0.90, 0.02),
        (Vector((-0.51, -0.10, 0.0)), Vector((-1.0, 0.0, 0.0)), 1.00, 0.01),
        (Vector((-0.41, -0.28, 0.0)), Vector((-0.66, -0.75, 0.0)).normalized(), 1.00, 0.00),
        (Vector((-0.21, -0.37, 0.0)), Vector((-0.22, -0.975, 0.0)).normalized(), 1.00, 0.00),
        (Vector((0.21, -0.37, 0.0)), Vector((0.22, -0.975, 0.0)).normalized(), 1.00, 0.00),
        (Vector((0.41, -0.28, 0.0)), Vector((0.66, -0.75, 0.0)).normalized(), 1.00, 0.00),
        (Vector((0.51, -0.10, 0.0)), Vector((1.0, 0.0, 0.0)), 1.00, 0.01),
        (Vector((0.50, 0.08, 0.0)), Vector((1.0, 0.0, 0.0)), 0.90, 0.02),
    ]
    stations_loc = [(to_loc(pos), n, ws, zo) for pos, n, ws, zo in stations_world]

    # Tooth ledge at Z_w = -0.325 so 0.148 m tall fangs reach Z_w = -0.187 (2.2 cm below UpperJaw ceiling!)
    profile_pts = [
        (-0.10, -0.335 - p.z),  # 0: inner floor edge
        (0.01, -0.310 - p.z),   # 1: inner tooth ledge
        (0.045, -0.315 - p.z),  # 2: outer top lip rim
        (0.050, -0.365 - p.z),  # 3: outer chin bevel
        (0.01, -0.398 - p.z),   # 4: lower chin bottom
        (-0.10, -0.398 - p.z),  # 5: inner chin underside
    ]
    face_mats = [2, 2, 0, 0, 0, 0]
    _sweep_horseshoe_arch(bm, uv_layer, stations_loc, profile_pts, face_mats)

    # Dark crimson inner jaw floor slab (stops at Y=+0.08 so +36 deg open never enters ThroatAbyss)
    floor_rows = [
        [(-0.42, 0.08, -0.315), (-0.15, 0.08, -0.315), (0.15, 0.08, -0.315), (0.42, 0.08, -0.315)],
        [(-0.42, -0.05, -0.325), (-0.16, -0.05, -0.325), (0.16, -0.05, -0.325), (0.42, -0.05, -0.325)],
        [(-0.42, -0.18, -0.335), (-0.18, -0.28, -0.335), (0.18, -0.28, -0.335), (0.42, -0.18, -0.335)],
    ]
    f_top = [[bm.verts.new(to_loc(Vector(pt))) for pt in row] for row in floor_rows]
    f_bot = [[bm.verts.new(to_loc(Vector((pt[0], pt[1], pt[2] - 0.060)))) for pt in row] for row in floor_rows]

    for r_idx in range(2):
        for k in range(3):
            ft = bm.faces.new((f_top[r_idx][k], f_top[r_idx][k + 1], f_top[r_idx + 1][k + 1], f_top[r_idx + 1][k]))
            ft.material_index = 2
            fb = bm.faces.new((f_bot[r_idx + 1][k], f_bot[r_idx + 1][k + 1], f_bot[r_idx][k + 1], f_bot[r_idx][k]))
            fb.material_index = 0
            for f in (ft, fb):
                for l in f.loops:
                    l[uv_layer].uv = (0.0, 0.0)
        for f in (
            bm.faces.new((f_top[r_idx][0], f_top[r_idx + 1][0], f_bot[r_idx + 1][0], f_bot[r_idx][0])),
            bm.faces.new((f_top[r_idx + 1][3], f_top[r_idx][3], f_bot[r_idx][3], f_bot[r_idx + 1][3])),
        ):
            f.material_index = 0
            for l in f.loops:
                l[uv_layer].uv = (0.0, 0.0)
    for k in range(3):
        f_back = bm.faces.new((f_top[0][k + 1], f_top[0][k], f_bot[0][k], f_bot[0][k + 1]))
        f_back.material_index = 0
        f_front = bm.faces.new((f_top[2][k], f_top[2][k + 1], f_bot[2][k + 1], f_bot[2][k]))
        f_front.material_index = 0
        for f in (f_back, f_front):
            for l in f.loops:
                l[uv_layer].uv = (0.0, 0.0)

    # Side hinge arms: horizontal bar below UpperJaw ceiling + vertical post at pivot (behind roof Y=+0.26)
    # Seated at X=+/-0.50 (outside ThroatAbyss +/-0.46 & inside UpperJaw +/-0.54)
    for side in (-1.0, 1.0):
        # Horizontal arm from Y_world=+0.06..+0.38 (local -0.29..+0.03), Z_world=-0.34..-0.24 (local -0.32..-0.22)
        _add_box_local(
            bm,
            uv_layer,
            center=Vector((side * 0.50, -0.13, -0.27)),
            size=Vector((0.04, 0.32, 0.10)),
            mat_idx=0,
        )
        # Vertical post at hinge pivot Y_world=+0.29..+0.39 (local -0.06..+0.04), Z_world=-0.26..+0.02 (local -0.24..+0.04)
        _add_box_local(
            bm,
            uv_layer,
            center=Vector((side * 0.50, -0.01, -0.10)),
            size=Vector((0.04, 0.10, 0.28)),
            mat_idx=0,
        )

    # 10 Prominent Staggered Lower Teeth
    # Rake backward (+Y) by ~21 deg in closed 0 deg pose so at +36 deg open they stand
    # tall and upright (~97% vertical!) matching swallow_climax_mockup.png!
    # At 0 deg closed, tip Z = -0.328 + 0.152*0.933 = -0.186 (2.1 cm below UpperJaw ceiling -0.165!)
    tooth_specs = [
        (0.068, -0.365, Vector((0.05, -1.0, 0.0)), 0.142, 0.046, 0.032, 0.05),
        (0.205, -0.352, Vector((0.22, -0.97, 0.0)), 0.152, 0.050, 0.034, 0.12),
        (0.355, -0.285, Vector((0.62, -0.78, 0.0)), 0.128, 0.042, 0.030, 0.34),
        (0.470, -0.180, Vector((0.92, -0.39, 0.0)), 0.110, 0.036, 0.026, 0.62),
        (0.515, -0.045, Vector((1.00, -0.05, 0.0)), 0.092, 0.032, 0.024, 0.86),
    ]
    for x_abs, y_w, out_d, length, hw, hd, u_c in tooth_specs:
        for side in (-1.0, 1.0):
            base_w = Vector((side * x_abs, y_w, -0.328))
            od = Vector((side * out_d.x, out_d.y, 0.0)).normalized()
            _add_pyramid_tooth(
                bm,
                uv_layer,
                base_center=to_loc(base_w),
                outward_dir=od,
                tip_dir=Vector((0.0, 0.36, 0.933)),
                half_width=hw,
                half_depth=hd,
                length=length,
                u_coord=u_c,
                mat_idx=1,
            )

    return _finalize_object("LowerJaw", bm, collection, [mat_shell, mat_teeth, mat_throat_dark], p)


def _build_throat_abyss(
    collection: bpy.types.Collection,
    mat_shell: bpy.types.Material,
    mat_outer: bpy.types.Material,
    mat_mid: bpy.types.Material,
    mat_abyss: bpy.types.Material,
) -> bpy.types.Object:
    """Build large continuous dark-crimson stepped octagonal throat funnel inside rear cranium box.

    The outer rectangular front bezel uses matte pitch-black Mat_Guardian_Shell (mat_idx = 0)
    so it merges seamlessly into the #05020A void with zero exposed red rectangle, while
    only the receding stepped octagonal throat funnel renders in dark blood-crimson -> black,
    tucked behind closed 0 deg jaws (Y_world >= +0.385).
    """
    bm = bmesh.new()
    p = THROAT_PIVOT_BL  # (0, +0.25, -0.18)

    def to_loc(v: Vector) -> Vector:
        return v - p

    # Outer dark box casing enclosing the tunnel from Y=+0.16 back to Y=+0.60
    # Kept strictly behind LowerJaw/UpperJaw inner plates (Y <= +0.34, wait: roof/floor end at +0.34?
    # Keep ThroatAbyss front at Y = +0.35? Wait: at +0.35 it sits just behind roof/floor +0.34!)
    # Let's check: UpperJaw roof & LowerJaw floor end at Y = +0.34, Z = -0.08..-0.36!
    # At Y = +0.35..+0.65, ThroatAbyss has ZERO intersection with UpperJaw/LowerJaw at 0 deg AND -24/+36!
    # Wait: let's check how big rx, rz look from front camera (0, -2.55, 0) at Y = +0.35!
    # Perspective at Y = +0.35 vs Y = 0.0 is 2.90 vs 2.55 (only 12% smaller), so setting rx=0.52, rz=0.22
    # makes it fill the ENTIRE open mouth cavity cleanly between upper and lower jaws!
    y_front = 0.385
    y_back = 0.74
    z_center = -0.22

    # 4 stepped concentric octagonal rings telescoping backward
    steps = [
        (y_front, 0.47, 0.41, 0.205, 1),  # Mat_Guardian_ThroatOuter (#3D0614)
        (0.47, 0.56, 0.30, 0.145, 1),     # Mat_Guardian_ThroatOuter
        (0.56, 0.65, 0.21, 0.100, 2),     # Mat_Guardian_ThroatMid (#1F030A)
        (0.65, 0.72, 0.13, 0.062, 3),     # Mat_Guardian_ThroatAbyss (#05020A)
    ]

    def oct_ring(y_w: float, rx: float, rz: float, z_c: float) -> list[bmesh.types.BMVert]:
        oct_coords = [
            (-0.54, -1.0),
            (0.54, -1.0),
            (1.0, -0.46),
            (1.0, 0.46),
            (0.54, 1.0),
            (-0.54, 1.0),
            (-1.0, 0.46),
            (-1.0, -0.46),
        ]
        return [bm.verts.new(to_loc(Vector((cx * rx, y_w, z_c + cz * rz)))) for cx, cz in oct_coords]

    # Outer dark housing shell enclosing back & sides (Mat_Guardian_Shell)
    # Z_min = -0.47 seals gap below LowerJaw (+36 deg -> -0.418) cleanly!
    # Z_max = +0.055 clears Eye pedestal (+0.069)!
    outer_box_front = [
        bm.verts.new(to_loc(Vector((-0.47, y_front, -0.47)))),
        bm.verts.new(to_loc(Vector((0.47, y_front, -0.47)))),
        bm.verts.new(to_loc(Vector((0.47, y_front, 0.055)))),
        bm.verts.new(to_loc(Vector((-0.47, y_front, 0.055)))),
    ]
    outer_box_back = [
        bm.verts.new(to_loc(Vector((-0.47, y_back, -0.47)))),
        bm.verts.new(to_loc(Vector((0.47, y_back, -0.47)))),
        bm.verts.new(to_loc(Vector((0.47, y_back, 0.055)))),
        bm.verts.new(to_loc(Vector((-0.47, y_back, 0.055)))),
    ]
    for k in range(4):
        nk = (k + 1) % 4
        f = bm.faces.new((outer_box_front[k], outer_box_back[k], outer_box_back[nk], outer_box_front[nk]))
        f.material_index = 0
    f_back_cap = bm.faces.new((outer_box_back[0], outer_box_back[3], outer_box_back[2], outer_box_back[1]))
    f_back_cap.material_index = 0

    # Front bezel connecting outer box rim to first large octagonal ring with mid-points so aspect <= 8!
    prev_ring = oct_ring(steps[0][0], steps[0][2], steps[0][3], z_center)
    v_bot_mid = bm.verts.new(to_loc(Vector((0.0, y_front, -0.47))))
    v_top_mid = bm.verts.new(to_loc(Vector((0.0, y_front, 0.055))))
    v_right_mid = bm.verts.new(to_loc(Vector((0.47, y_front, z_center))))
    v_left_mid = bm.verts.new(to_loc(Vector((-0.47, y_front, z_center))))

    bezel_faces = [
        (outer_box_front[0], v_bot_mid, prev_ring[0]),
        (v_bot_mid, prev_ring[1], prev_ring[0]),
        (v_bot_mid, outer_box_front[1], prev_ring[1]),
        (outer_box_front[1], v_right_mid, prev_ring[2], prev_ring[1]),
        (v_right_mid, outer_box_front[2], prev_ring[3], prev_ring[2]),
        (outer_box_front[2], v_top_mid, prev_ring[4], prev_ring[3]),
        (v_top_mid, prev_ring[5], prev_ring[4]),
        (v_top_mid, outer_box_front[3], prev_ring[5]),
        (outer_box_front[3], v_left_mid, prev_ring[6], prev_ring[5]),
        (v_left_mid, outer_box_front[0], prev_ring[7], prev_ring[6]),
        (outer_box_front[0], prev_ring[0], prev_ring[7]),
    ]
    for q in bezel_faces:
        f = bm.faces.new(q)
        f.material_index = 0

    for idx, (yf, yb, rx, rz, mat_idx) in enumerate(steps):
        ring_back = oct_ring(yb, rx, rz, z_center)
        for k in range(8):
            nk = (k + 1) % 8
            f = bm.faces.new((prev_ring[k], ring_back[k], ring_back[nk], prev_ring[nk]))
            f.material_index = mat_idx
        if idx < len(steps) - 1:
            next_yf, _, n_rx, n_rz, n_mat = steps[idx + 1]
            next_ring = oct_ring(next_yf, n_rx, n_rz, z_center)
            for k in range(8):
                nk = (k + 1) % 8
                f = bm.faces.new((ring_back[k], next_ring[k], next_ring[nk], ring_back[nk]))
                f.material_index = n_mat
            prev_ring = next_ring
        else:
            f_cap = bm.faces.new(list(reversed(ring_back)))
            f_cap.material_index = 3

    # Rear matte shell cheek-baffle behind jaw hinge sweep (Y_world in [+0.58, +0.74])
    # Seals the ~1 cm side cheek slits (X ~ +/-0.475) visible in front.png while
    # staying >= 1.8 cm behind LowerJaw's +36 deg open swing (Y_max ~ +0.562) and
    # >= 1.4 cm below Eye pedestal (Z_min = +0.069).
    _add_box_local(
        bm,
        None,
        center=to_loc(Vector((0.0, 0.66, -0.2075))),
        size=Vector((1.16, 0.16, 0.525)),
        mat_idx=0,
    )

    return _finalize_object(
        "ThroatAbyss",
        bm,
        collection,
        [mat_shell, mat_outer, mat_mid, mat_abyss],
        p,
    )


# ---------------------------------------------------------------------------
# Programmatic BVHTree Self-Intersection Verification
# ---------------------------------------------------------------------------
def _verify_pair_overlaps(objs: list[bpy.types.Object]) -> dict[str, int]:
    """Compute triangle-vs-triangle overlap counts across all distinct object pairs."""
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    bvhs: dict[str, BVHTree] = {}
    for obj in objs:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.transform(obj.matrix_world)
        bvhs[obj.name] = BVHTree.FromBMesh(bm)
        bm.free()

    overlaps: dict[str, int] = {}
    for i in range(len(objs)):
        for j in range(i + 1, len(objs)):
            a, b = objs[i].name, objs[j].name
            hits = bvhs[a].overlap(bvhs[b])
            if hits:
                overlaps[f"{a}__vs__{b}"] = len(hits)
    return overlaps


# ---------------------------------------------------------------------------
# Custom Dark-Void Verification Renders (Spec Section 5.4)
# ---------------------------------------------------------------------------
def _render_void_shot(
    out_path: Path,
    cam_data: bpy.types.Camera,
    cam_obj: bpy.types.Object,
    hidden_objs: list[bpy.types.Object],
    mouth_light: bpy.types.Object | None,
    res_x: int = 1024,
    res_y: int = 576,
    samples: int = 40,
) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Filmic"
    try:
        scene.view_settings.look = "Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.25

    if scene.world is None:
        scene.world = bpy.data.worlds.new("_VoidWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = review_studio.srgb_hex_to_linear("#05020A")
        bg.inputs["Strength"].default_value = 0.04

    studio_col = bpy.data.collections.get("_ReviewStudio")
    saved_studio: list[tuple[bpy.types.Object, bool]] = []
    if studio_col:
        for lo in studio_col.objects:
            saved_studio.append((lo, lo.hide_render))
            lo.hide_render = True

    saved_vis: list[tuple[bpy.types.Object, bool]] = []
    for o in hidden_objs:
        saved_vis.append((o, o.hide_render))
        o.hide_render = True

    if mouth_light is not None:
        mouth_light.hide_render = False

    prev_cam = scene.camera
    scene.camera = cam_obj
    bpy.context.view_layer.update()
    try:
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
    finally:
        scene.camera = prev_cam
        for o, hr in saved_vis:
            o.hide_render = hr
        for lo, hr in saved_studio:
            lo.hide_render = hr
        if mouth_light is not None:
            mouth_light.hide_render = True
        bpy.context.view_layer.update()


def build_all() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Generate packed pixel-art textures & copy to REVIEW_DIR
    eye_tex_src = SRC_DIR / "tex_guardian_eye.png"
    tooth_tex_src = SRC_DIR / "tex_guardian_tooth.png"
    generate_eye_texture(eye_tex_src)
    generate_tooth_texture(tooth_tex_src)
    shutil.copy2(eye_tex_src, REVIEW_DIR / "tex_guardian_eye.png")
    shutil.copy2(tooth_tex_src, REVIEW_DIR / "tex_guardian_tooth.png")

    # 2. Materials (all doubleSided=False)
    mat_shell = _make_matte_material(
        "Mat_Guardian_Shell", "#08050E", roughness=0.96, metallic=0.0, specular=0.0
    )
    mat_eye = _make_textured_material(
        "Mat_Guardian_Eye",
        eye_tex_src,
        interpolation="Closest",
        roughness=1.0,
        specular=0.0,
        emission_strength=1.6,
    )
    mat_teeth = _make_textured_material(
        "Mat_Guardian_Teeth",
        tooth_tex_src,
        interpolation="Closest",
        roughness=0.85,
        specular=0.05,
        emission_strength=0.42,
    )
    mat_throat_outer = _make_matte_material(
        "Mat_Guardian_ThroatOuter",
        "#3D0614",
        roughness=0.92,
        metallic=0.0,
        specular=0.0,
        emission_hex="#3D0614",
        emission_strength=0.14,
    )
    mat_throat_mid = _make_matte_material(
        "Mat_Guardian_ThroatMid",
        "#1F030A",
        roughness=0.92,
        metallic=0.0,
        specular=0.0,
        emission_hex="#1F030A",
        emission_strength=0.07,
    )
    mat_throat_abyss = _make_matte_material(
        "Mat_Guardian_ThroatAbyss", "#05020A", roughness=0.96, metallic=0.0, specular=0.0
    )
    mat_throat_dark = _make_matte_material(
        "Mat_Guardian_ThroatDark",
        "#2B040E",
        roughness=0.92,
        metallic=0.0,
        specular=0.0,
        emission_hex="#2B040E",
        emission_strength=0.08,
    )

    # 3. Build 9 Named Objects in `SecretsGuardian` Collection
    col = bpy.data.collections.new("SecretsGuardian")
    bpy.context.scene.collection.children.link(col)

    eye_l = _build_eye("EyeLeft", -1.0, EYE_LEFT_POS_BL, col, mat_eye, mat_shell)
    eye_r = _build_eye("EyeRight", 1.0, EYE_RIGHT_POS_BL, col, mat_eye, mat_shell)
    lid_ul = _build_upper_eyelid("EyelidUpperLeft", -1.0, EYELID_UPPER_LEFT_PIVOT_BL, col, mat_shell)
    lid_ur = _build_upper_eyelid("EyelidUpperRight", 1.0, EYELID_UPPER_RIGHT_PIVOT_BL, col, mat_shell)
    lid_ll = _build_lower_eyelid("EyelidLowerLeft", EYELID_LOWER_LEFT_PIVOT_BL, col, mat_shell)
    lid_lr = _build_lower_eyelid("EyelidLowerRight", EYELID_LOWER_RIGHT_PIVOT_BL, col, mat_shell)
    upper_jaw = _build_upper_jaw(col, mat_shell, mat_teeth, mat_throat_dark)
    lower_jaw = _build_lower_jaw(col, mat_shell, mat_teeth, mat_throat_dark)
    throat_abyss = _build_throat_abyss(col, mat_shell, mat_throat_outer, mat_throat_mid, mat_throat_abyss)

    asset_objs = [
        eye_l,
        eye_r,
        lid_ul,
        lid_ur,
        lid_ll,
        lid_lr,
        upper_jaw,
        lower_jaw,
        throat_abyss,
    ]

    # 4. Programmatic Zero Self-Intersection Verification (0 deg closed & -24/+36 deg open)
    closed_overlaps = _verify_pair_overlaps(asset_objs)

    upper_jaw.rotation_euler = (math.radians(UPPER_JAW_OPEN_DEG), 0.0, 0.0)
    lower_jaw.rotation_euler = (math.radians(LOWER_JAW_OPEN_DEG), 0.0, 0.0)
    open_overlaps = _verify_pair_overlaps(asset_objs)

    # Restore 0 deg closed rest pose before saving .blend & exporting .glb
    upper_jaw.rotation_euler = (0.0, 0.0, 0.0)
    lower_jaw.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    if closed_overlaps or open_overlaps:
        raise RuntimeError(
            f"Mesh self-intersection detected! closed={closed_overlaps}, open={open_overlaps}"
        )

    # 5. Save .blend at closed 0 deg rest pose & export .glb
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))

    bpy.ops.object.select_all(action="DESELECT")
    for obj in asset_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = upper_jaw

    bpy.ops.export_scene.gltf(
        filepath=str(EXPORT_PATH),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_materials="EXPORT",
        export_animations=False,
    )

    hinge_pivots_three = {
        "EyeLeft": _bl_to_three_list(EYE_LEFT_POS_BL),
        "EyeRight": _bl_to_three_list(EYE_RIGHT_POS_BL),
        "EyelidUpperLeft": _bl_to_three_list(EYELID_UPPER_LEFT_PIVOT_BL),
        "EyelidUpperRight": _bl_to_three_list(EYELID_UPPER_RIGHT_PIVOT_BL),
        "EyelidLowerLeft": _bl_to_three_list(EYELID_LOWER_LEFT_PIVOT_BL),
        "EyelidLowerRight": _bl_to_three_list(EYELID_LOWER_RIGHT_PIVOT_BL),
        "UpperJaw": _bl_to_three_list(JAW_PIVOT_BL),
        "LowerJaw": _bl_to_three_list(JAW_PIVOT_BL),
        "ThroatAbyss": _bl_to_three_list(THROAT_PIVOT_BL),
    }

    manifest = inspect_glb.write_export_manifest(
        EXPORT_PATH,
        REVIEW_DIR / "export_manifest.json",
        extra={
            "asset_id": ASSET_ID,
            "forward_axis_three": "+Z",
            "jaw_rest_pose_deg": {"UpperJaw": 0.0, "LowerJaw": 0.0},
            "jaw_open_pose_deg": {"UpperJaw": UPPER_JAW_OPEN_DEG, "LowerJaw": LOWER_JAW_OPEN_DEG},
            "hinge_pivots_three": hinge_pivots_three,
            "blink_animation_hint": {
                "method": "scale_y",
                "upper_eyelids_scale_y": 2.6,
                "lower_eyelids_scale_y": 4.6,
            },
            "clearance_checks": {
                "closed_0deg_overlaps": closed_overlaps,
                "open_m24_p36_overlaps": open_overlaps,
                "all_clear": True,
            },
        },
    )

    # 6. Pose Jaws OPEN (-24 deg / +36 deg) for Cycles CPU Studio Turntable
    upper_jaw.rotation_euler = (math.radians(UPPER_JAW_OPEN_DEG), 0.0, 0.0)
    lower_jaw.rotation_euler = (math.radians(LOWER_JAW_OPEN_DEG), 0.0, 0.0)
    bpy.context.view_layer.update()

    rendered = review_studio.render_asset_turntable(
        asset_objects=asset_objs,
        output_dir=str(REVIEW_DIR),
        forward_axis="-Y",
        ortho_cardinals=False,
        symmetric=False,
        resolution=512,
        samples=32,
        backdrop_hex="#23202E",
        contact_sheet=True,
    )

    # 7. Render 3 Custom Dark-Void Verification Frames (Spec Section 5.4)
    void_col = bpy.data.collections.new("_VoidVerify")
    bpy.context.scene.collection.children.link(void_col)

    cam_data = bpy.data.cameras.new("_VoidCamData")
    cam_data.type = "PERSP"
    cam_data.sensor_fit = "VERTICAL"
    cam_data.angle = math.radians(42.0)
    cam_obj = bpy.data.objects.new("_VoidCam", cam_data)
    cam_obj.location = Vector((0.0, -2.55, 0.0))
    direction = (Vector((0.0, 0.0, 0.0)) - cam_obj.location).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    void_col.objects.link(cam_obj)

    # Soft deep crimson internal mouth point light illuminating the throat funnel & jaw interior smoothly
    light_data = bpy.data.lights.new("_MouthCrimsonLightData", type="POINT")
    light_data.energy = 16.0
    light_data.color = review_studio.srgb_hex_to_linear("#991028")[:3]
    light_data.shadow_soft_size = 0.22
    mouth_light = bpy.data.objects.new("_MouthCrimsonLight", light_data)
    mouth_light.location = Vector((0.0, 0.14, -0.22))
    mouth_light.hide_render = True
    void_col.objects.link(mouth_light)

    # 7a. void_eyes_only.png
    void_eyes_only_path = REVIEW_DIR / "void_eyes_only.png"
    _render_void_shot(
        void_eyes_only_path,
        cam_data,
        cam_obj,
        hidden_objs=[upper_jaw, lower_jaw, throat_abyss],
        mouth_light=None,
    )
    rendered.append(str(void_eyes_only_path))

    # 7b. void_mouth_open.png
    void_mouth_open_path = REVIEW_DIR / "void_mouth_open.png"
    _render_void_shot(
        void_mouth_open_path,
        cam_data,
        cam_obj,
        hidden_objs=[],
        mouth_light=mouth_light,
    )
    rendered.append(str(void_mouth_open_path))

    # 7c. void_eyes_blink.png (using scale.z blink closure from top/bottom mounts!)
    ul_scale = lid_ul.scale.copy()
    ur_scale = lid_ur.scale.copy()
    ll_scale = lid_ll.scale.copy()
    lr_scale = lid_lr.scale.copy()
    lid_ul.scale.z = 2.6
    lid_ur.scale.z = 2.6
    lid_ll.scale.z = 4.6
    lid_lr.scale.z = 4.6
    void_eyes_blink_path = REVIEW_DIR / "void_eyes_blink.png"
    try:
        _render_void_shot(
            void_eyes_blink_path,
            cam_data,
            cam_obj,
            hidden_objs=[upper_jaw, lower_jaw, throat_abyss],
            mouth_light=None,
        )
        rendered.append(str(void_eyes_blink_path))
    finally:
        lid_ul.scale = ul_scale
        lid_ur.scale = ur_scale
        lid_ll.scale = ll_scale
        lid_lr.scale = lr_scale

    for cname in ("_VoidVerify", "_ReviewStudio"):
        c = bpy.data.collections.get(cname)
        if c:
            for o in list(c.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(c)

    return {
        "export_path": str(EXPORT_PATH),
        "manifest_path": str(REVIEW_DIR / "export_manifest.json"),
        "total_triangles": manifest.get("total_triangles"),
        "glb_bytes": manifest.get("glb_bytes"),
        "mesh_quality": manifest.get("mesh_quality"),
        "clearance_checks": manifest.get("clearance_checks"),
        "named_nodes": manifest.get("nodes"),
        "warnings": manifest.get("warnings"),
        "rendered": rendered,
    }


if __name__ == "__main__":
    summary = build_all()
    print("BUILD_SUMMARY:", summary)
