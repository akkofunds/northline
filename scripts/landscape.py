"""Author the shared close scenery in Blender. All parts are instanced.
blender -b --factory-startup -P scripts/landscape.py -- ../canopy.png
node scripts/pack-assets.mjs landscape.glb
"""
from math import pi, cos, sin, copysign
from pathlib import Path
from mathutils import Vector, noise
import bpy
import bmesh
import random
import sys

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

# Trees share a unit height. The crown texture holds close-ups of six
# different shoots baked separately from real geometry in foliage.py.
def tree(name, kind):
    r = random.Random(1291+kind).uniform
    broad = kind == 2
    larch = kind == 1
    shoots = []
    bark = (.137,.082,.048) if not broad else (.115,.095,.07)
    up = Vector((0,0,1))
    lean = Vector((r(-.04,.04),r(-.024,.024),0))

    def radial(a):
        return Vector((cos(a),sin(a),0))

    def centre(z):
        return up*z+lean*z**2+Vector((sin(z*11)*.006,sin(z*18)*.004,0))

    def timber(a,b,ra,rb,n=5):
        pipe(a,b,ra,bark,n,rb)

    # Slightly fluted trunk, widening below the crown and into root flares.
    steps = [-.14,0,.062,.134,.24,.34,.43,.53,.61,.72,.82,.91,.993]
    for j,z in enumerate(steps[:9] if broad else steps):
        radius = (.022 if broad else .0135)*(1.06-z)**.72*(1+max(0,.12-abs(z))*4)
        start = len(verts)
        for k in range(12):
            d = radial(k*pi/6)
            v = centre(z)+d*radius*(1+(-1)**k*.092)
            light = (.58+.33*(k%2))*r(.67,1.32)
            vertex(v,tuple(c*light for c in bark))
            if j:
                a,b = start+k,start+(k+1)%12
                faces.append((a-12,b-12,b,a))
    for k in range(7):
        timber(centre(.069),radial(k*.90)*r(.032,.061)-up*.025,.009,.002)

    if broad:
        for j in range(12):
            a = j*2.4+r(-.52,.52)
            z = .22+j*.029
            d = radial(a)
            base = centre(z)
            fork = base+d*r(.035,.103)+up*r(.103,.172)
            timber(base,fork,.012,.009,7)
            for k in range(3):
                delta = r(-.57,.57)+.45*(k-1)
                side = radial(a+delta)
                limb = fork+side*r(.079,.168)*(1-j*.049)+up*r(.068,.163)
                timber(fork,limb,.007,.0035)
                for n in range(3):
                    out = radial(a+delta+r(-1.03,1.03))
                    tip = limb+out*r(.026,.069)+up*r(.023,.059)
                    timber(limb,tip,.003,.001,4)
                    # Layer sprays around the end of the fork.
                    for k2 in range(4):
                        phi = k2*pi*.5+r(-.5,.5)
                        direction = (radial(phi)+out*.48+up*r(-.96,1.38)).normalized()
                        length = min(r(.095,.154),(.996-tip.z)/max(.25,direction.z))
                        shoots.append((tip-up*.021,direction*length,phi,r(.62,1.05),r(-1,1),int(r(0,3))))
    else:
        for j in range(112 if larch else 134):
            f = j/(111 if larch else 133)
            z = (.22 if larch else .105)*(1-f)+.981*f+r(-.012,.012)
            a = j*2.4+r(-.6,.6)
            reach = (.22 if larch else .198)*(1-f**1.6)**.93*r(.42,1.14)+.009
            d = radial(a)
            start = centre(z)
            elbow = start+d*reach*.42+up*reach*r(-.22,.07)
            end = start+d*reach+up*(reach*(r(-.36,.21)+f**4*.62)+.007)
            timber(start,elbow,.0029*(1-f*.69),.0017*(1-f*.6),4)
            timber(elbow,end,.0018*(1-f*.6),.0003,3)
            # Side sprays hang from the stem. At the top they turn upwards.
            for sign in (-1,1):
                for i in range(2):
                    t = r(.08,.24)+i*.33
                    p = start.lerp(elbow,t*2) if t<.5 else elbow.lerp(end,(t-.5)*2)
                    angle = a+sign*r(.29,1.1)
                    v = radial(angle)*.53+up*(r(-.39,.07)+.19*f**4)
                    if larch:
                        v.z += .117
                    shoots.append((p,v*reach,angle,r(.54,.86),sign*r(.36,1.27),2 if larch else int(r(0,2))))
            shoots.append((elbow,end-elbow,a,.74,r(-.51,.51),int(r(0,3))))
    finish(name+'Wood' if kind else 'Bark')

    for p,v,a,width,roll,tile in shoots:
        side = radial(a+pi*.5)
        cross = (side*cos(roll)+side.cross(v.normalized())*sin(roll))*v.length*width*.5
        start = len(verts)
        light = r(.84,1.32)*(1.08 if not larch else 1.23)
        scale = (1.13,1,.89) if larch else (.81,1,1.12) if not broad else (1,1,1)
        for j in range(3):
            f = j*.5
            mid = p+v*f-up*v.length*(.108 if j==1 else 0)
            ao = (.49+.28*f+.47*p.z)*light
            for k in range(2):
                vertex(mid+cross*(2*k-1),tuple(x*ao for x in scale),((tile+k)/3,(int(broad)+f)*.5))
            if j:
                b = start+j*2
                faces.append((b-2,b-1,b+1,b))
    finish(name+'Leaves' if kind else 'Sprays',True)


tree('Spruce',0)
tree('Larch',1)
tree('Oak',2)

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


# Bake the same models at distance. Use the real bark and masked leaves
# in the shadow rays so the distant texture retains the gaps in the canopy.
scene = bpy.context.scene
for ob in scene.objects:
    ob.hide_render = True
atlas = bpy.data.images.load(str(dest.parent.parent / 'public/assets/alpine/branches.webp'))
for foliage in (True,False):
    m = bpy.data.materials.new('Canopy' if foliage else 'Wood')
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .88
    shader.inputs['Specular IOR Level'].default_value = .12
    color = tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Color'
    output = color.outputs[0]
    if foliage:
        image = tree.nodes.new('ShaderNodeTexImage')
        image.image = atlas
        mix = tree.nodes.new('ShaderNodeMixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1
        tree.links.new(output,mix.inputs[1])
        tree.links.new(image.outputs[0],mix.inputs[2])
        tree.links.new(image.outputs[1],shader.inputs['Alpha'])
        output = mix.outputs[0]
        tree.links.new(output,shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value = .19
    tree.links.new(output,shader.inputs['Base Color'])
    for j,part in enumerate(['Sprays','LarchLeaves','OakLeaves'] if foliage else ['Bark','LarchWood','OakWood']):
        ob = scene.objects[part]
        ob.data.materials.append(m)
        ob.hide_render = False
        ob.location = ([-.9,-.3,.6][j],0,-.5)
        ob.scale = (.96,.96,.96)
bpy.ops.object.camera_add(location=(0,-5,0),rotation=(pi/2,0,0))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 2.4
scene.world = bpy.data.worlds.new('Canopy')
scene.world.color = (.93,.96,1)
bpy.ops.object.light_add(type='SUN',rotation=(.72,-.52,0))
bpy.context.object.data.energy = 2.24
bpy.context.object.data.angle = .38
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.max_bounces = 1
scene.cycles.transparent_max_bounces = 36
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x,scene.render.resolution_y = 1920,800
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.filepath = str(Path(sys.argv[-1]).resolve() if '--' in sys.argv else dest.with_name('canopy.png'))
bpy.ops.render.render(write_still=True)
