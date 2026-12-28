"""
Blender 3D Character Generator for Metro Dash
Run inside Blender:
  blender --background --python scripts/build_blender_characters.py
"""
import bpy

SKINS = [
    ("Dash", (0.93, 0.26, 0.26, 1), (0.14, 0.38, 0.92, 1), (0.98, 0.75, 0.14, 1)),
    ("Volt", (0.02, 0.71, 0.83, 1), (0.12, 0.16, 0.23, 1), (0.66, 0.33, 0.97, 1)),
    ("Kage", (0.12, 0.16, 0.22, 1), (0.06, 0.09, 0.16, 1), (0.86, 0.15, 0.15, 1)),
    ("Midas", (0.96, 0.62, 0.04, 1), (0.20, 0.25, 0.33, 1), (0.99, 0.94, 0.54, 1)),
    ("Rex", (0.09, 0.64, 0.29, 1), (0.08, 0.50, 0.24, 1), (0.98, 0.80, 0.08, 1)),
    ("Nova", (0.92, 0.28, 0.60, 1), (0.19, 0.18, 0.51, 1), (0.22, 0.74, 0.97, 1)),
]


def make_mat(name, color):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = 0.42
    return mat


def create_runner(name, x_offset, hoodie_col, pants_col, accent_col):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)

    hoodie_mat = make_mat(f"{name}_Hoodie", hoodie_col)
    pants_mat = make_mat(f"{name}_Pants", pants_col)
    accent_mat = make_mat(f"{name}_Accent", accent_col)
    skin_mat = make_mat(f"{name}_Skin", (0.95, 0.78, 0.63, 1))

    def add_part(primitive_fn, part_name, loc, scale, mat):
        primitive_fn(location=loc, scale=scale)
        obj = bpy.context.active_object
        obj.name = f"{name}_{part_name}"
        obj.data.materials.append(mat)
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        col.objects.link(obj)
        return obj

    add_part(bpy.ops.mesh.primitive_cube_add, "Torso", (x_offset, 0, 1.25), (0.34, 0.22, 0.42), hoodie_mat)
    add_part(bpy.ops.mesh.primitive_cube_add, "Backpack", (x_offset, -0.24, 1.28), (0.24, 0.12, 0.30), accent_mat)
    add_part(bpy.ops.mesh.primitive_uv_sphere_add, "Head", (x_offset, 0, 1.92), (0.24, 0.24, 0.26), skin_mat)
    add_part(bpy.ops.mesh.primitive_uv_sphere_add, "Cap", (x_offset, 0, 2.02), (0.25, 0.26, 0.16), accent_mat)

    for side, sx in [("L", -0.15), ("R", 0.15)]:
        add_part(bpy.ops.mesh.primitive_cylinder_add, f"Leg_{side}", (x_offset + sx, 0, 0.48), (0.10, 0.10, 0.42), pants_mat)
        add_part(bpy.ops.mesh.primitive_cube_add, f"Shoe_{side}", (x_offset + sx, 0.06, 0.08), (0.11, 0.18, 0.08), accent_mat)

    for side, sx in [("L", -0.44), ("R", 0.44)]:
        add_part(bpy.ops.mesh.primitive_cylinder_add, f"Arm_{side}", (x_offset + sx, 0, 1.22), (0.08, 0.08, 0.34), hoodie_mat)


if __name__ == "__main__":
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for idx, (name, h, p, a) in enumerate(SKINS):
        create_runner(name, (idx - 2.5) * 2.2, h, p, a)
