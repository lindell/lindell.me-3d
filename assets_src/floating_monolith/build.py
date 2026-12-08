"""Deterministic Blender build script for `floating_monolith`.

Builds the low-poly faceted elongated diamond/octahedron horizon landmark,
saves `assets_src/floating_monolith/floating_monolith.blend`, exports
`public/assets/models/floating_monolith.glb`, renders Cycles CPU review
previews via `review_studio.py`, and writes `export_manifest.json` via
`inspect_glb.py`.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

import bmesh
import bpy

REPO_ROOT = Path("/home/lindell/DevZone/lindell_me_3d")
SCRIPTS_DIR = Path("/home/lindell/.gemini/config/skills/oneshot-three/scripts")
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import inspect_glb
import review_studio

ASSET_ID = "floating_monolith"
BLEND_PATH = REPO_ROOT / "assets_src" / ASSET_ID / f"{ASSET_ID}.blend"
EXPORT_PATH = REPO_ROOT / "public" / "assets" / "models" / f"{ASSET_ID}.glb"
REVIEW_DIR = Path(
    os.environ.get(
        "REVIEW_DIR",
        str(REPO_ROOT / ".oneshot" / "reviews" / "assets" / ASSET_ID / "iter_1"),
    )
)

# Canonical dimensions (meters): 0.75m W x 0.75m D x 2.10m H
# Geometric center at (0, 0, 0); upper pyramid ~54% (1.134m), lower ~46% (0.966m).
HALF_W = 0.375
Z_TOP = 1.050
Z_BOT = -1.050
Z_EQ = -0.084  # Z_TOP - 0.54 * 2.10 = 1.050 - 1.134 = -0.084


def _make_material(name: str, hex_color: str, roughness: float = 0.45, metallic: float = 0.08) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = review_studio.srgb_hex_to_linear(hex_color)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def build_asset() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    asset_col = bpy.data.collections.new("FloatingMonolith")
    scene.collection.children.link(asset_col)

    mesh = bpy.data.meshes.new("FloatingMonolithMesh")
    obj = bpy.data.objects.new("FloatingMonolith", mesh)
    asset_col.objects.link(obj)

    mat_upper = _make_material("Mat_Monolith_Upper", "#7A62B8", roughness=0.45, metallic=0.08)
    mat_lower = _make_material("Mat_Monolith_Lower", "#543E91", roughness=0.45, metallic=0.08)
    obj.data.materials.append(mat_upper)
    obj.data.materials.append(mat_lower)

    bm = bmesh.new()
    # Equatorial corners: front corner points toward Blender -Y (Three.js +Z)
    v_front = bm.verts.new((0.0, -HALF_W, Z_EQ))
    v_right = bm.verts.new((HALF_W, 0.0, Z_EQ))
    v_back = bm.verts.new((0.0, HALF_W, Z_EQ))
    v_left = bm.verts.new((-HALF_W, 0.0, Z_EQ))
    v_top = bm.verts.new((0.0, 0.0, Z_TOP))
    v_bot = bm.verts.new((0.0, 0.0, Z_BOT))

    upper_faces = [
        bm.faces.new((v_front, v_right, v_top)),
        bm.faces.new((v_right, v_back, v_top)),
        bm.faces.new((v_back, v_left, v_top)),
        bm.faces.new((v_left, v_front, v_top)),
    ]
    lower_faces = [
        bm.faces.new((v_right, v_front, v_bot)),
        bm.faces.new((v_back, v_right, v_bot)),
        bm.faces.new((v_left, v_back, v_bot)),
        bm.faces.new((v_front, v_left, v_bot)),
    ]

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in upper_faces:
        f.smooth = False
        f.material_index = 0
        for idx, loop in enumerate(f.loops):
            loop[uv_layer].uv = ((0.0, 0.0), (1.0, 0.0), (0.5, 1.0))[idx]
    for f in lower_faces:
        f.smooth = False
        f.material_index = 1
        for idx, loop in enumerate(f.loops):
            loop[uv_layer].uv = ((0.0, 1.0), (1.0, 1.0), (0.5, 0.0))[idx]

    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    # Apply transforms cleanly
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Save clean source .blend before adding temporary _ReviewStudio rig
    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))

    # Export ONLY the asset collection object(s) to .glb
    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in asset_col.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(EXPORT_PATH),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_animations=False,
    )

    # Render Cycles CPU turntable + hero + directional sunset lit previews
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)
    rendered = review_studio.render_asset_turntable(
        asset_objects=list(asset_col.objects),
        output_dir=str(REVIEW_DIR),
        forward_axis="-Y",
        ortho_cardinals=False,
        symmetric=True,
        hero_pitch_deg=8.0,
        hero_azimuth_deg=25.0,
        hero_lighting={
            "sun_energy": 2.4,
            "sun_color_hex": "#FFD6B8",
            "sun_euler_deg": (-52.0, -30.0, 20.0),
            "ambient_strength": 0.45,
        },
        resolution=512,
        samples=32,
        backdrop_hex="#E0E2E6",
        contact_sheet=True,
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
        "total_triangles": manifest["total_triangles"],
        "glb_bytes": manifest["glb_bytes"],
        "bounds_yup": manifest["bounds_yup"],
        "warnings": manifest["warnings"],
    }


if __name__ == "__main__":
    result = build_asset()
    print("BUILD_RESULT:", result)
