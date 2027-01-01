"""Create separate first-person interiors from the game's three vehicle meshes.
Run in Blender's background mode from the repository root with Node on PATH.
The original vehicle paint, glass, wheel rigs and trim maps stay in the game.
"""
import bpy
import json
import math
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
with TemporaryDirectory() as staging:
    dump = Path(staging)/'cabin.json'
    run(['node', str(root/'scripts/cockpit-source.mjs'), str(dump)], check=True)
    source = json.loads(dump.read_text())


def triples(data):
    return zip(data[::3], data[1::3], data[2::3])


def blender(p):
    return (p.x, -p.z, p.y)


# Fixed cosine-weighted rays. Soften contact shadows under eyebrows,
# along the steering column and in the footwells. No moving shadows baked in.
rays = []
for k in range(24):
    a = k*2.39996323
    r = math.sqrt((k+.5)/24)
    rays.append((math.cos(a)*r, math.sin(a)*r, math.sqrt(1-r*r)))


def shade(tree, p, n):
    t = n.orthogonal().normalized()
    b = n.cross(t)
    origin = p + n*.0012
    total = .0
    for x,y,z in rays:
        d = tree.ray_cast(origin, t*x + b*y + n*z, .31)[3]
        if d is not None:
            total += (1-d/.31)**1.6
    return max(.31, 1-total/24*.91)


def cabin(src):
    pos = [Vector(p) for p in triples(src['positions'])]
    normals = [Vector(n).normalized() for n in triples(src['normals'])]
    uvs = [Vector((u, 1-v)) for u,v in zip(src['uv'][::2], src['uv'][1::2])]
    faces = list(triples(src['faces']))
    tree = BVHTree.FromPolygons(pos, faces, all_triangles=True)
    refined, mids = [], {}

    def midpoint(i,j):
        key = min(i,j),max(i,j)
        if key in mids:
            return mids[key]
        a,b = pos[i],pos[j]
        d = b-a
        na,nb = normals[i],normals[j]
        p = (a+b)*.5
        # Retain authored flat panels, hard corners and all UV splits.
        if p.z > .25 or p.y < .37 or d.length < .014 or not .68 < na.dot(nb) < .99997:
            return None
        delta = (nb*nb.dot(d) - na*na.dot(d))*.09375
        if delta.length > .0016:
            delta.length = .0016
        mids[key] = len(pos)
        pos.append(p+delta)
        normals.append((na+nb).normalized())
        uvs.append((uvs[i]+uvs[j])*.5)
        return mids[key]

    for i,j,k in faces:
        if min(pos[i].z,pos[j].z,pos[k].z) > .41:
            continue  # The rear seats are only needed on the exterior model.
        abc = [i,j,k]
        edges = [midpoint(i,j),midpoint(j,k),midpoint(k,i)]
        count = 3-edges.count(None)
        if count == 0:
            refined.append((i,j,k))
        elif count == 3:
            a,b,c = edges
            refined.extend([(i,a,c),(a,j,b),(b,k,c),(a,b,c)])
        else:
            offset = ((edges.index(None)+1)%3 if count == 2
                      else next(q for q,m in enumerate(edges) if m is not None))
            i,j,k = abc[offset:]+abc[:offset]
            a,b,_ = edges[offset:]+edges[:offset]
            refined.append((i,a,k))
            if count == 2:
                refined.extend([(a,j,b),(b,k,a)])
            else:
                refined.append((a,j,k))

    mesh = bpy.data.meshes.new(src['name'])
    mesh.from_pydata([blender(p) for p in pos], [], refined)
    mesh.update()
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.normals_split_custom_set_from_vertices([blender(n) for n in normals])
    uv = mesh.uv_layers.new(name='UVMap')
    for loop in mesh.loops:
        uv.data[loop.index].uv = uvs[loop.vertex_index]
    color = mesh.color_attributes.new(name='Occlusion', type='BYTE_COLOR', domain='POINT')
    for i in {l.vertex_index for l in mesh.loops}:
        light = shade(tree, pos[i], normals[i])
        color.data[i].color = (light,light,light,1)
    obj = bpy.data.objects.new(src['name'],mesh)
    bpy.context.scene.collection.objects.link(obj)
    print(src['name'],len(refined),'triangles',len(mids),'new surface points',flush=True)


for part in source:
    cabin(part)
dest = root/'models/cockpits.glb'
bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB', export_vertex_color='ACTIVE',
                          export_active_vertex_color_when_no_material=True, export_materials='NONE',
                          export_yup=True, export_animations=False, export_cameras=False)
