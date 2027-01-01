"""Build the reusable road details with Blender 5.x, in metres.
blender --background --factory-startup --python scripts/road-kit.py
node scripts/pack-assets.mjs road-kit.glb
X points out from the carriageway, Y runs along it, Z is height.
"""
from pathlib import Path
from math import pi, cos, sin
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
points, faces, paints = [], [], []


def face(indices, paint):
    faces.append(indices)
    paints.append(paint)


def extrude(path, lo, hi, color, axis=2):
    # Counterclockwise outline in the plane perpendicular to axis.
    n, start = len(path), len(points)
    for z in (lo, hi):
        for x, y in path:
            q = [x, y, z]
            points.append(q if axis == 2 else [z,x,y])
    face(list(range(start+n-1, start-1, -1)), color)
    face(list(range(start+n, start+2*n)), color)
    for i in range(n):
        a, b = start+i, start+(i+1) % n
        face([a, b, b+n, a+n], color)


def block(x, y, z, w, length, height, color, bevel=0.0):
    a, b, e = w/2, length/2, bevel
    border = [(-a+e, -b), (a-e, -b), (a, -b+e), (a, b-e),
              (a-e, b), (-a+e, b), (-a, b-e), (-a, -b+e)]
    if not e:
        border = [(-a, -b), (a, -b), (a, b), (-a, b)]
    extrude([(x+u, y+v) for u, v in border], z-height/2, z+height/2, color)


def bolt(x, y, z, r, color):
    extrude([(y+r*cos(i*pi/3), z+r*sin(i*pi/3)) for i in range(6)],
            x-.012, x+.012, color, 0)


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    if mesh.validate():
        raise ValueError(name + " needed geometry repairs")
    colors = mesh.color_attributes.new(name="Pigment", type='BYTE_COLOR', domain='CORNER')
    for poly, paint in zip(mesh.polygons, paints):
        shade = 1 if poly.normal.z > .4 else .82 if poly.normal.z > -.2 else .54
        tint = tuple(shade*((paint >> i) & 255)/255 for i in (16, 8, 0)) + (1,)
        for loop in poly.loop_indices:
            colors.data[loop].color_srgb = tint
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    points.clear()
    faces.clear()
    paints.clear()


# Cast frame and two rows of open grating over a dark recessed bed.
block(0, 0, .004, .53, 1.12, .008, 0x161819, .024)
for x in [-.248, 0, .248]:
    block(x, 0, .012, .034, 1.1, .012, 0x757572, .006)
for y in [-.527, .527]:
    block(0, y, .012, .463, .043, .012, 0x595d5f)
for k in range(-8, 9):
    block(0, .059*k, .011, .462, .023, .012, 0x505254 if k % 3 else 0x414448)
finish("StormDrain")

# Zinc guardrail spacer, H-section post, fixing plate and two amber reflectors.
block(.225, 0, .16, .32, .37, .074, 0x5b5e61, .021)
for x in (.181, .315):
    block(x, 0, .477, .019, .168, .599, 0xb4b8b7)
block(.248, 0, .477, .124, .027, .599, 0x737a81)
block(.12, 0, .633, .16, .138, .157, 0x777878)
for h in (.539, .754):
    bolt(-.004, 0, h, .027, 0x484846)
    bolt(-.021, 0, h, .017, 0xc9cac9)
block(.084, 0, .869, .133, .048, .184, 0x292d32, .008)
for d in (-1, 1):
    block(.084, d*.027, .895, .098, .011, .096, 0xffac45)
finish("RailShoe")

# Each 3 m unit rises in cross-section. The relieved leading and
# trailing edges form shallow transverse ribs above the base paint.
for j in range(8):
    a = -1.49 + j*.375
    profile = [(.014, 0), (.019, .009), (.068, .031), (.239, .031),
               (.321, .018), (.352, .005), (.356, 0)]
    start = len(points)
    for x in (.011, 1.108):
        points.extend((x, a+t, .002+x*.04248+z) for t,z in profile)
    for i in range(len(profile)-1):
        k = start+i
        face([k, k+7, k+8, k+1], [0x6f7277, 0xbec0bd, 0xfefcf6, 0xdbdbd8, 0xafb1af, 0x858687][i])
    face(list(range(start, start+7)), 0x8a8986)
    face(list(range(start+13, start+6, -1)), 0xa6a69e)
finish("KerbRibs")

# Raised pavement marker, with bevelled housing and recessed glass.
block(0, 0, .009, .155, .205, .016, 0x333439, .024)
block(0, 0, .019, .121, .151, .024, 0xd4d3c6, .022)
for n in [-1, 1]:
    block(0, n*.076, .021, .085, .017, .019, 0xffbb58)
finish("RoadStud")

dest = Path(__file__).resolve().parents[1] / "models" / "road-kit.glb"
bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB', export_vertex_color='ACTIVE',
                          export_active_vertex_color_when_no_material=True, export_materials='NONE',
                          export_yup=True, export_animations=False, export_cameras=False)
print("Wrote", dest)
