"""Bake Kaze's crowd from posed 3D figures with Blender Cycles.
blender -b -t 6 -P scripts/stand-crowd.py -- /path/to/fans.png
"""
from mathutils import Matrix, Vector
from math import sin, cos, pi
import random
import bpy
import sys

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(1027)
pick, rand = random.choice, random.uniform
vertices, indices, materials = [], [], []
palette = {}
origin = Matrix.Identity(4)


def rings(profile, paint, transform=Matrix.Identity(4), count=12):
    base = len(vertices)
    mat = origin @ transform
    for k, (x, y, z, rx, ry) in enumerate(profile):
        for j in range(count):
            t = 2*pi*j/count
            vertices.append(mat @ Vector((x+rx*cos(t), y+ry*sin(t), z)))
            if k:
                b = base+(k-1)*count
                u, v = b+j, b+(j+1) % count
                indices.append((u, v, v+count, u+count))
                materials.append(palette.setdefault(paint, len(palette)))


def bulb(point, radius, paint, transform=Matrix.Identity(4)):
    x, y, z = point
    w, d, h = radius
    rings([(x, y, z+sin(t*pi/8)*h, w*cos(t*pi/8), d*cos(t*pi/8)) for t in range(-4,5)], paint, transform)


def arm(a, b, r0, r1, paint):
    delta = Vector(b)-Vector(a)
    m = Matrix.Translation(a) @ delta.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    rings([(0,0,t*delta.length,r,r) for t,r in [(-.12,0), (0,r0), (.34,r0*1.07), (1,r1), (1.1,0)]], paint, m, 9)


def supporter(pose):
    skin = pick(['be8056','efb18d','f6c8a5','905039','c98866','945742','e7a67b'])
    hair = pick(['241e23','262328','51382b','896b4a','2e201c'])
    shirt = pick(['c73325','f7f7ec','952126','2b4262','d03427','16365e','ffa128','136e6d','272732','ece6dc','232535','365c99','113982'])
    cap = pick(['111629', shirt, 'f0e4dc','c6291a'])
    pants = pick(['192537','26232a','41557a','1f2437','846b5b'])
    trim = pick(['f3f3df','232636','d8d7d2'])
    for n in [-1,1]:
        x = n*.111
        arm((x,.03,.13),(x,-.34,.113),.105,.088,pants)
        arm((x,-.34,.113),(x,-.355,-.27),.09,.064,pants)
        bulb((x,-.421,-.291),(.073,.135,.061),trim)
    # Loose jersey with creases at the hips and a ribbed collar.
    rings([(0,dy,z,w,d) for z,w,d,dy in [
        (0,.18,.133,.05),(.144,.22,.153,0),(.177,.204,.138,.01),(.205,.21,.151,.01),
        (.242,.202,.139,.01),(.38,.199,.14,.0),(.51,.222,.162,-.016),(.609,.207,.129,-.02),
        (.65,.145,.115,-.017),(.68,.074,.079,-.026)]],shirt)
    bulb((0,-.02,.653),(.109,.113,.035),trim)
    bulb((0,-.035,.701),(.078,.076,.107),skin)
    bulb((.107,-.153,.514),(.032,.012,.037),trim)
    head = Matrix.Translation((0,-.04,.837)) @ Matrix.Rotation(rand(-.55,.6),4,'Z') @ Matrix.Rotation(rand(-.21,.15),4,'X')
    rings([(0,y,z,w,d) for z,w,d,y in [
        (-.141,.017,.031,-.06),(-.122,.065,.063,-.037),(-.073,.091,.093,-.016),
        (-.026,.103,.107,-.01),(.034,.103,.114,0),(.096,.093,.107,0),(.144,.063,.079,0),(.155,0,0,0)]],skin,head)
    for n in [-1,1]:
        bulb((.103*n,0,-.022),(.02,.015,.034),skin,head)
        bulb((.044*n,-.109,.004),(.031,.006,.007),hair,head)
        bulb((.043*n,-.11,-.009),(.014,.008,.006),'261e21',head)
    bulb((0,-.117,-.033),(.017,.019,.026),skin,head)
    bulb((0,-.105,-.077),(.028,.006,.007),'75372e',head)
    bulb((0,.026,.074),(.112,.118,.102),hair,head)
    if rand(0,1)<.52:
        bulb((0,.004,.095),(.122,.14,.087),cap,head)
        bulb((0,-.118,.058),(.12,.115,.014),cap,head)
        bulb((0,-.131,.109),(.03,.006,.017),trim,head)
    elif rand(0,1)<.47:
        bulb((0,.077,-.016),(.137,.097,.23),hair,head)
    if rand(0,1)<.42:
        for n in [-1,1]:
            bulb((.05*n,-.112,-.012),(.051,.018,.032),'101625',head)
            bulb((.05*n,-.127,.001),(.035,.004,.006),'688099',head)
    for n in [-1,1]:
        shoulder = (.196*n,-.026,.563)
        if pose == 0 or (pose == 1 and n>0):
            elbow = (.278*n,-.12,.848)
            hand = (.314*n,-.17,1.106)
        elif pose==2:
            elbow = (.225*n,-.31,.55)
            hand = (.084*n,-.414,.79)
            bulb((0,-.42,.804),(.094,.022,.054),'20212c')
        elif pose==3:
            elbow = (.241*n,-.235,.383)
            hand = (.047*n,-.37,.564)
        else:
            elbow = (.239*n,-.076,.282)
            hand = (.125*n,-.335,.203)
        cuff = Vector(shoulder).lerp(Vector(elbow),.62)
        bulb(shoulder,(.078,.086,.078),shirt)
        arm(shoulder,elbow,.067,.051,skin)
        arm(shoulder,cuff,.088,.079,shirt)
        arm(Vector(shoulder).lerp(cuff,.86),cuff,.081,.081,trim)
        arm(elbow,hand,.052,.034,skin)
        bulb(hand,(.046,.04,.058),skin)


# 16 x 4 atlas. One cell covers 1 x 2 metres at the bleachers.
for j in range(4):
    for i in range(16):
        origin = Matrix.Translation((i-7.5,0,j*2-3.44)) @ Matrix.Rotation(rand(-.51,.51),4,'Z')
        origin @= Matrix.Diagonal((rand(.85,1.05),1,rand(.89,1.08),1))
        supporter(pick([0,1,2,3,3,4,4,4,4,4,4,4]))

mesh = bpy.data.meshes.new('Kaze supporters')
mesh.from_pydata(vertices,[],indices)
obj = bpy.data.objects.new(mesh.name, mesh)
scene.collection.objects.link(obj)
for code in palette:
    m = bpy.data.materials.new(code)
    m.diffuse_color = tuple((x/255)**2.2 for x in bytes.fromhex(code))+(1,)
    m.use_nodes = True
    surface = m.node_tree.nodes.get("Principled BSDF")
    surface.inputs['Base Color'].default_value = m.diffuse_color
    surface.inputs['Roughness'].default_value = .69
    mesh.materials.append(m)
for p,m in zip(mesh.polygons,materials):
    p.material_index = m
    p.use_smooth = True
bpy.ops.object.camera_add(location=(0,-15,0),rotation=(pi/2,0,0))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 16
scene.world = bpy.data.worlds.new('Stand')
scene.world.color = (.55,.65,.8)
bpy.ops.object.light_add(type='SUN',rotation=(.91,-.46,-.29))
sun = bpy.context.object.data
sun.energy = 3.45
sun.angle = .29
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.render.resolution_x, scene.render.resolution_y = 2048,1024
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.filepath = str(__import__('pathlib').Path(sys.argv[-1]).resolve())
bpy.ops.render.render(write_still=True)
