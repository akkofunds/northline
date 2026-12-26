"""Author the shared close scenery in Blender. All parts are instanced.
blender -b --factory-startup -P scripts/landscape.py
node scripts/pack-assets.mjs landscape.glb
"""
from math import pi, cos, sin, copysign
from pathlib import Path
from mathutils import Vector, noise
import bpy
import bmesh
import random

bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(5758)
noise.seed_set(319)
rng = random.uniform
verts, faces, colors, coords = [], [], [], []


def vertex(p, c, uv=(0,0)):
    verts.append(tuple(p))
    colors.append((*c,1))
    coords.append(uv)


def finish(name, uv=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    data = mesh.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT')
    for a,c in zip(data.data,colors):
        a.color = c
    if uv:
        tex = mesh.uv_layers.new()
        for loop in mesh.loops:
            tex.data[loop.index].uv = coords[loop.vertex_index]
    for face in mesh.polygons:
        face.use_smooth = True
    mesh.update()
    ob = bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    verts.clear()
    faces.clear()
    colors.clear()
    coords.clear()
    return ob


# Split gneiss sheets. Compress a rough icosphere against several joint
# planes, then erode along bedding and run smaller cracks across the grain.
def gneiss(seed, level):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=level,radius=1)
    bm.verts.index_update()
    offset = Vector((seed*1.771,seed*.315,seed*5.9))
    for v in bm.verts:
        x, y, z = [copysign(abs(f)**.57,f) for f in v.co]
        x = min(x,1.19-.55*y+.22*z)
        x = max(x,-1.13+.44*y-.24*z)
        z = min(z,.92+.27*x-.265*y,1.13-.52*x+.07*y)
        p = Vector((x,y,z))
        a = Vector((x,y,(z-.25*x+.13*y)*3.3))+offset
        bands = noise.fractal(a,1.04,2.23,4)
        joints = noise.voronoi(.99*p+offset)[0]
        groove = max(0,1-(joints[1]-joints[0])*16)
        chips = noise.fractal(p*6+offset,1.02,2.13,3)
        cut = .07*groove+max(0,.22-bands)*.046
        angular = noise.noise(p*2+offset)
        p *= 1+angular*.21+chips*.052+bands*.11-cut
        p.x += p.z*(.17 if seed%2 else -.07)
        shade = min(.97,max(.24,.78+.19*bands+.13*chips-3.4*cut+.13*z))
        vertex(p,(shade,shade*.99,shade*.96))
    for f in bm.faces:
        faces.append(tuple(v.index for v in f.verts))
    bm.free()
    ob = finish('Gneiss'+str(seed))
    # Weighted creases on the biggest breaks retain a smooth worn edge.
    ob.data.set_sharp_from_angle(angle=1.13)


def pipe(a,b,width,color,n=8,end=None):
    p,d = Vector(a),Vector(b)-Vector(a)
    rot = d.to_track_quat('Z','Y')
    start = len(verts)
    for i,r in enumerate((width,width if end is None else end)):
        for k in range(n):
            t = 2*pi*k/n
            vertex(p+d*i + rot @ Vector((cos(t)*r,sin(t)*r,0)),color)
    for k in range(n):
        l,m = start+k,start+(k+1)%n
        faces.append((l,m,m+n,l+n))
    faces.append(tuple(range(start+n-1,start-1,-1)))
    faces.append(tuple(range(start+n,start+2*n)))


for j in range(3):
    gneiss(j,4)
gneiss(3,3)

# Full 3D spruce in unit height. Alternate spreading sprays with steep
# hanging curtains of needles. Each whorl has a different angular offset.
pipe((0,0,-.165),(0,0,.96),.013,(.12,.073,.05),10,.001)
for k in range(13):
    t = k/13
    for i in range(7):
        a = i*2*pi/7+2.4*k+rng(-.19,.19)
        length = (.202-.145*t)*rng(.63,1.08)
        z = .236+.703*t+rng(-.021,.022)
        pipe((0,0,z),(length*.71*cos(a),length*.71*sin(a),z+.036*t-.041),
             .0037*(1-.45*t),(.114,.07,.045),5,.0008)
finish('Bark')
for k in range(18):
    t = k/18
    for i in range(8):
        angle = i*pi/4+2.39*k+rng(-.25,.25)
        length = min(.218*(1-t)**.62,.186+.29*t)*rng(.62,1.15)
        h = .231+.75*t+rng(-.026,.026)
        w = length*rng(.21,.34)
        lean = rng(.26,.54)*(1-t)
        rad = Vector((cos(angle),sin(angle),0))
        axis = Vector((-sin(angle),cos(angle),0))
        tint = rng(.75,1.21)*(.68+.4*t)
        for layer in range(2):
            width = w if not layer else w*.19
            base = len(verts)
            for n in range(4):
                u = n/3
                z = h+length*(.19*t*u+.13*u**4-lean*u)
                for side in (-1,1):
                    fall = side*(.24 if layer==0 else .81)*w
                    p = rad*(length*u)+axis*width*side+Vector((0,0,z+fall))
                    s = tint*(.41+.68*u)*(.75 if layer else 1.)
                    vertex(p,(s,s,s),(.5+side*.5,u))
                if n:
                    a = base+2*n
                    faces.append((a-2,a,a+1,a-1))
finish('Sprays',True)

# Galvanised roof lattice with top and bottom chords and diagonal struts.
metal = (.38,.419,.468)
steel = (.12,.164,.203)
for z in (0,.69):
    for y in [-.112,.112]:
        pipe((-3.5,y,z),(3.5,y,z),.051,metal)
for i in range(11):
    a = -3.5+i*.7
    z = .69*(i%2)
    pipe((a,-.114,z),(a,.114,z),.037,steel)
    if i>0:
        for y in (-.112,.112):
            pipe((a-.7,y,.69-z),(a,y,z),.039,metal)
finish('RoofTruss')

# Rounded panoramic lift carriage, opening doors and separate glazing.
def coach(levels):
    start = len(verts)
    for j,(z,w,d,c) in enumerate(levels):
        for k in range(32):
            a = 2*pi*k/32
            vertex((w*copysign(abs(cos(a))**.55,cos(a)),d*copysign(abs(sin(a))**.55,sin(a)),z),c)
            if j:
                u = start+32*(j-1)
                a,b = u+k,u+(k+1)%32
                faces.append((a,b,b+32,a+32))
    faces.append(tuple(range(start+31,start-1,-1)))
    faces.append(tuple(range(len(verts)-32,len(verts))))


red = (.91,.032,.019)
white = (.95,.95,.91)
seal = (.013,.017,.025)
coach([(-5.85,1.69,1.16,seal),(-5.69,2.03,1.3,steel),(-5.56,2.12,1.37,red),
       (-5.48,2.16,1.39,white),(-5.39,2.16,1.39,white),(-5.29,2.18,1.4,red),
       (-4.86,2.22,1.42,red),(-4.8,2.22,1.42,seal)])
coach([(-3.28,2.18,1.39,seal),(-3.18,2.22,1.46,red),(-3.05,2.17,1.42,red),
       (-2.92,2.07,1.31,red),(-2.86,1.75,1.17,steel)])
for n in (-1,1):
    pipe((0,1.44*n,-5.1),(.59,1.44*n,-5.1),.073,white)
    pipe((.295,1.44*n,-5.39),(.295,1.44*n,-4.81),.073,white)
    for x in (-1.58,-.72,0,.72,1.58):
        y = (1-abs(x/2.24)**3.64)**.275*1.45*n
        pipe((x,y,-4.85),(x,y,-3.2),.05,seal)
    pipe((2.23*n,0,-4.87),(2.23*n,0,-3.22),.061,seal)
    pipe((1.17*n,0,-2.88),(0,0,-1.93),.094,steel)
    pipe((.46*n,-.15,-.094),(.46*n,.15,-.094),.17,seal,12)
pipe((0,0,-2.54),(0,0,-.12),.126,metal)
pipe((-.84,0,-.17),(.84,0,-.17),.096,steel)
finish('Gondola')
coach([(-4.82,2.18,1.39,(.011,.023,.032)),(-4.16,2.23,1.44,(.029,.076,.126)),
       (-3.23,2.15,1.38,(.17,.26,.36))])
finish('Glazing')

# Crossarm, walkway, handrail and flanged rollers above the lift towers.
for x in (-.59,.59):
    for z in (0,1.04):
        pipe((x,-5.89,z),(x,5.89,z),.123,steel)
    for i in range(-5,6):
        pipe((x,i,0),(x,i+1,1.04),.068,metal)
        pipe((x,i,1.04),(x,i+1,0),.068,metal)
    pipe((x,-5.8,2.15),(x,5.8,2.15),.056,metal)
    for y in range(-5,6,2):
        pipe((x,y,1),(x,y,2.15),.049,metal)
for n in (-1,1):
    pipe((0,0,-3.85),(0,4.95*n,0),.17,steel)
    pipe((-1.93,n*4,.72),(1.93,n*4,.72),.138,steel)
    for i in range(-2,3):
        pipe((i*.78,n*4-.22,.32),(i*.78,n*4+.22,.32),.31,seal,14)
        pipe((i*.78,n*4-.26,.32),(i*.78,n*4+.26,.32),.17,metal,12)
finish('Sheaves')

# Three interlocking safety tyres. A hollow sidewall, bead, shoulder and
# recessed grooves on the tread stay legible on the nearest apex.
for i in range(3):
    start = len(verts)
    for j,(z,r,b) in enumerate([(0,.205,.32),(.015,.344,.7),(.043,.38,.98),
          (.075,.388,.88),(.081,.377,.39),(.088,.388,.95),(.148,.388,.84),
          (.155,.377,.29),(.162,.388,.97),(.194,.379,.86),(.227,.345,.73),
          (.235,.224,.44),(.207,.186,.21),(0,.205,.18)]):
        for k in range(24):
            t = 2*pi*k/24
            vertex((cos(t)*r+.015*sin(i),sin(t)*r,.23*i+z),(b,b,b))
            if j:
                u = start+(j-1)*24
                a,c = u+k,u+(k+1)%24
                faces.append((a,c,c+24,a+24))
finish('Tyres')

dest = Path(__file__).resolve().parents[1] / 'models' / 'landscape.glb'
bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_vertex_color='ACTIVE',
                          export_active_vertex_color_when_no_material=True,export_materials='NONE',
                          export_yup=True,export_animations=False,export_cameras=False)
