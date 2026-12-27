"""Bake 3D shoots into a transparent atlas. Run in Blender background mode.
blender -b -t 4 --factory-startup -P scripts/foliage.py -- branches.png
"""
import bpy
from mathutils import Vector
from math import cos, sin, pi
from pathlib import Path
import sys
import random

bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(8765)
r = random.uniform
scene = bpy.context.scene
verts, faces, slots = [], [], []


def strip(a,b,w,slot,tilt=0):
    # A folded blade, aligned with its stem.
    d = b-a
    e = Vector((d.y,-d.x,0)).normalized()*w
    e.z = w*tilt
    i = len(verts)
    for j,(t,size) in enumerate(((0,.034),(.16,.65),(.42,1),(.7,.73),(.86,.44),(1,.007))):
        mid = a+d*t
        verts.extend((mid-e*size,mid+Vector((0,0,w*.17*size)),mid+e*size))
        if j:
            for k in range(2):
                p = i+3*j+k
                faces.append((p-3,p-2,p+1,p))
                slots.append(slot)


def stem(a,b,w,slot):
    e = Vector((b.y-a.y,a.x-b.x,0)).normalized()*w
    i = len(verts)
    verts.extend((a-e,a+e,b+e*.29,b-e*.29))
    faces.append((i,i+1,i+2,i+3))
    slots.append(slot)


def needles(a,b,bright,thin):
    stem(a,b,.0035,1)
    for k in range(41):
        f = k/41
        u = a.lerp(b,f)
        t = k*2.4
        d = (b-a).normalized()
        v = d*r(.45,1.53)+Vector((-d.y*cos(t),d.x*cos(t),sin(t)))
        shade = int(r(0,2.7)+bright+f*1.1)
        stem(u,u+v*r(.012,.029),r(.0014,.0031)*(1 if thin else 1.45),2+shade)


def sprig(a,b,light,variant):
    stem(a,b,.006,0)
    d = b-a
    for j in range(11 if variant==2 else 15):
        f = .09+j/(12 if variant==2 else 16)
        p = a.lerp(b,f)
        q = d.normalized()
        e = Vector((q.y,-q.x,r(-.6,.6)))*(-1)**j
        v = q*r(.24,.56)+e*r(.26,.61)
        needles(p,p+v*(1.3-f*.86)*r(.08,.21),light,variant==2)
    needles(a.lerp(b,.72),b,light+1,False)


def leaves(a,b,light):
    stem(a,b,.003,0)
    for j in range(13):
        f = .22+j*.06
        p = a.lerp(b,f)
        t = j*2.41+r(-.75,.75)
        d = Vector((cos(t),sin(t),r(-.7,.8)))+(b-a).normalized()*.57
        v = d.normalized()*r(.038,.088)
        stem(p,p+v*.24,.0014,1)
        strip(p+v*.17,p+v,r(.012,.032),int(r(0,3.3)+light)+9,r(-1.2,1.2))


for row in range(2):
    for col in range(3):
        start = len(verts)
        p = Vector((col+.5,row+.02,0))
        tall = p+Vector((r(-.04,.04),.88,.04))
        stem(p,tall,.0125,0)
        n = [29,21,18][col] if not row else 12+col
        for i in range(n):
            f = .06+.9*i/n
            u = p.lerp(tall,f)
            w = (.085+.285*(1-f)**.65)*(-1)**i*r(.62,1.14)
            h = min(.9-u.y+row,r(.02,.18)+.06*col)
            v = u+Vector((w,h,r(-.08,.08)))
            light = int(r(0,1.9)+f)
            if row:
                stem(u,v,.005,0)
                for k in range(6):
                    q = u.lerp(v,.13+.146*k)
                    leaves(q,q+Vector((w*.15,(-1)**k*r(.05,.144),r(-.08,.08))),light)
            else:
                sprig(u,v,light,col)
        if row:
            leaves(p.lerp(tall,.7),tall,2)
        else:
            sprig(p.lerp(tall,.8),tall,2,col)

        # Fit the entire shoot in its cell, including its finest tips.
        shoot = verts[start:]
        radius = max(abs(v.x-col-.5) for v in shoot)
        low,high = min(v.y for v in shoot),max(v.y for v in shoot)
        for v in shoot:
            v.x = col-1+(v.x-col-.5)*.484/radius
            v.y = row-.986+.972*(v.y-low)/(high-low)

mesh = bpy.data.meshes.new('Shoots')
mesh.from_pydata(verts,[],faces)
obj = bpy.data.objects.new(mesh.name,mesh)
scene.collection.objects.link(obj)
for c in ['5c4737','756450','30422e','3d5833','4c6636','677d44','7b944e','93a559','abbd69',
          '3b5024','506d27','6b8a33','859f3a','9cb54e','b7c964','cdd878']:
    m = bpy.data.materials.new(c)
    m.diffuse_color = tuple((x/255)**2.2 for x in bytes.fromhex(c))+(1,)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = m.diffuse_color
    bsdf.inputs['Roughness'].default_value = .93
    mesh.materials.append(m)
for f,k in zip(mesh.polygons,slots):
    f.material_index = k
    f.use_smooth = k >= 9
bpy.ops.object.camera_add(location=(0,0,5))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 3
scene.world = bpy.data.worlds.new('Diffuse')
scene.world.color = (.49,.53,.62)
bpy.ops.object.light_add(type='SUN',rotation=(-.48,-.62,0))
bpy.context.object.data.energy = 2.9
bpy.context.object.data.angle = .38
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.max_bounces = 1
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x,scene.render.resolution_y = 1920,1280
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.filepath = str(Path(sys.argv[-1]).resolve())
bpy.ops.render.render(write_still=True)
