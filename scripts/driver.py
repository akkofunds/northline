"""Build the driver's gloves, suit and instrument pods in Blender.
All lofts in millimetres. X across the rim, Y up, Z toward the driver.
The right glove is mirrored at runtime. Its origin is the rim centreline.
"""
from math import sin, cos, tau, pi, sqrt, exp
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, tint = [], [], []
black, palm, hide, pad, seam = 0x0d0f11, 0x181a1e, 0x26282b, 0x41464b, 0x62666a
ivory, piping, signal = 0xe1e5e7, 0xa9b3be, 0xeb4d30


def face(ids, color):
    faces.append(ids)
    tint.append(color)


def skin(rows, color, closed=True):
    n = len(rows[0])
    k = len(verts)
    for j, row in enumerate(rows):
        verts.extend(row)
        if j:
            b = k + j*n
            for i in range(n):
                h = (i+1) % n
                face([b-n+i, b-n+h, b+h, b+i], color)
    if closed:
        face(list(reversed(range(k, k+n))), color)
        b = k+(len(rows)-1)*n
        face(list(range(b, b+n)), color)


def export_part(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x*.001, -z*.001, y*.001) for x,y,z in verts], [], faces)
    colors = mesh.color_attributes.new(name="Fabric", type="BYTE_COLOR", domain="CORNER")
    for poly, col in zip(mesh.polygons, tint):
        for i in poly.loop_indices:
            colors.data[i].color_srgb = (*[((col >> s) & 255)/255 for s in (16,8,0)], 1)
        poly.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    tint.clear()


def loft(sections, color, sides=24, shape=1):
    # Flatten the palm across its width, without flattening the fingertips.
    def power(v):
        return (1 if v >= 0 else -1)*abs(v)**shape
    skin([[(x+w*power(cos(i*tau/sides)), y+h*power(sin(i*tau/sides)), z)
           for i in range(sides)] for z,x,y,w,h in sections], color)


def tube(path, radius, color, sides=10, up=(0,1,0), oval=1):
    path = [Vector(v) for v in path]
    radii = radius if isinstance(radius, list) else [radius]*len(path)
    u = Vector(up)
    rows = []
    for i,(v,r) in enumerate(zip(path,radii)):
        d = (path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        u = (u-d*d.dot(u)).normalized()
        b = d.cross(u)
        rows.append([v+r*(oval*cos(j*tau/sides)*u+sin(j*tau/sides)*b) for j in range(sides)])
    skin(rows, color)


# Metacarpals sweep from the ulnar heel round the outside of the rim.
loft([(-11,31,6,9,33),(-3,33,4,12,40),(7,32,3,15,43),
      (17,29,0,18,45),(26,22,-4,23,45),(38,18,-9,27,43),
      (50,18,-14,28,40),(66,21,-20,29,36),(84,26,-25,29,32),
      (92,26,-25,22,25)], palm, 32, .79)
# Four independently curled fingers, with reinforced knuckles and side stitching.
for i,y in enumerate([33,11,-11,-31]):
    k = [1,1.035,.98,.87][i]
    path = [(31,y,27),(34,y,16),(34,y+1,5),(32,y+1,-6),(28,y,-16),
            (21,y,-25),(11,y,-30),(0,y,-32),(-10,y,-30),(-18,y,-24),
            (-23,y,-17),(-25,y,-10)]
    if i == 3:
        path = path[:-2]
    tube(path,[k*r for r in [12,13,13,12,11,11,10,10,10,10,8,4][:len(path)]],hide,16)
    tube([(44,y,18),(45,y,7),(43,y,-4),(39,y,-15),(33,y,-22)],
         [2,4,4,3,1],pad,10,oval=2.1)
    tube([(41,y+8,24),(43,y+8,10),(40,y+8,-6),(33,y+8,-19)],.62,seam,6)
    for z in [0,5]:
        tube([(44,y-6,z),(47,y,z+1),(44,y+6,z+1)],.75,black,6,up=(1,0,0))
# Thumb base cradles the near face, the tip hooks over the spoke.
tube([(11,0,54),(9,12,42),(4,22,34),(-6,27,31),(-16,30,27),
      (-24,33,20),(-29,36,10),(-30,38,0),(-29,39,-6)],
     [15,20,19,17,15,14,13,10,5],hide,20)
# The edge welt sits on the thumb gusset, following the grip around the wheel.
tube([(15,26,50),(7,33,47),(-3,38,42),(-13,40,37),(-23,42,32)],
     [.35,.82,.82,.82,.4],seam,7)
# The dorsal trim follows the base loft from the knuckles to the cuff.
tube([(42,19,11),(43,17,23),(43,17,34),(42,15,49),(44,8,64),(49,0,82)],1.1,piping,8)
tube([(36,-35,13),(39,-39,26),(41,-44,39),(43,-44,59),(48,-43,77)],1.05,seam,7)
# Soft reinforcement on the thumb web.
tube([(27,15,46),(19,20,44),(7,24,42),(1,25,39)],
     [2,6,7,2],hide,12,oval=1.08)
# Fit a close-cut glove. Keep the gripping surface on the 19 mm rim
# and take the extra thickness out of the padding and finger spacing.
def slim(x,y,z):
    radius = sqrt(x*x+z*z)
    outside = max(0, radius-19)
    scale = 1-.25*outside/max(radius,1)
    # Taper the palm to the wrist without shortening the fingers.
    wrist = min(1, max(0,(z-32)/36))
    return (x*(scale*(1-wrist)+.78*wrist), .82*y, z*(scale*(1-wrist)+wrist))


verts[:] = [slim(*v) for v in verts]
export_part("Gauntlet")

# Wrist joint at the centre of the watch strap. The rig aims each forearm
# at the driver's elbow and uses a separate rotation for the hand.
def sleeve(t,a):
    fold = (sin(35*t+2.9*sin(a+.63))+sin(63*t+3*sin(a-.2))*.5)
    # Gather the fabric under the wrist strap before the first exposed folds.
    roll = 3.4*exp(-((t-.268-.021*sin(3*a))/.034)**2)
    r = 33+19*t+fold*(2.5+1.1*sin(7*t)) + 1.1*cos(7*a-4*t) + roll
    r = min(r, 31+max(0,t-.17)*195)
    return (r*cos(a),r*1.04*sin(a),315*t)


skin([[sleeve(j/52,i*tau/36) for i in range(36)] for j in range(53)],palm)
for a in [1.12,2.02,2.09]:
    tube([sleeve(j/52,a) for j in range(11,53)],1.55 if a==2.02 else .95,
         hide if a==1.12 else seam,6)
# Low-profile gauntlet cuff and closure.
loft([(-19,0,0,30,32),(-9,0,0,38,40),(12,0,0,40,41),(35,0,0,40,42),
      (57,0,0,43,44),(61,0,0,44,45),(63,0,0,42,43)],black,32)
for z,w,h,c in [(3,40,42,pad),(33,41,43,seam),(56,45,46,ivory),(61,45,46,signal)]:
    loft([(z-2,0,0,w-2,h-2),(z-1,0,0,w,h),(z+1,0,0,w,h),(z+2,0,0,w-2,h-2)],c,32)
loft([(5,0,0,40,42),(7,0,0,42,44),(30,0,0,42,45),(32,0,0,41,43)],hide,32)
for a in [1.71,1.88,2.05]:
    tube([(43*cos(a),45*sin(a),9),(43*cos(a),46*sin(a),29)],1.45,piping,6)
# Narrow the strap, shorten the gauntlet and let the forearm broaden
# slightly towards the elbow. Keep the original articulation span.
verts[:] = [(.755*x, .755*y, z-.16*min(max(z,0),63)) for x,y,z in verts]
export_part("Sleeve")


def bezel(name,w,h,cut,recess,visor):
    # An eight sided lens with a stepped, soft-cornered machined lip.
    # Leave the centre open for the game canvas. Top half overhangs
    # the lens to keep the cowl visible above the live instruments.
    def ring(edge,depth,radius=3):
        a,b = w/2+edge,h/2+edge
        c = h*cut+.58*edge
        points = [(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),
                  (a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]
        points = [Vector((x,y)) for x,y in points]
        row = []
        for i,p in enumerate(points):
            left = p+(points[i-1]-p).normalized()*radius
            right = p+(points[(i+1)%8]-p).normalized()*radius
            for t in (0,.25,.5,.75,1):
                x,y = (1-t)**2*left+2*t*(1-t)*p+t*t*right
                row.append((x,y,depth+max(0,y/b)*visor*min(1,max(0,edge/10))))
        return row

    profile = [(-.8,-3),(-.8,1.4),(.25,2.6),(2,3.5),(3,3.6),(4.3,3.1),
               (5,2.1),(6,2.2),(7,3.7),(9,5),(12,5),(15,4),(17,1),(20,-recess)]
    rows = [ring(e,z,3+max(0,e)*.29) for e,z in profile]
    for j,col in enumerate([black,0x414652,0x929aa2,0x484d52,black,black,
                            black,0x303238,0x383c43,0x2b2e34,0x222426,black,black]):
        skin(rows[j:j+2], col, False)
    # Fine stitch along the visor contour, inset from the edge.
    ridge = ring(10.5,5.12,6)
    for i in [3,4,5]:
        a,b = Vector(ridge[i*5+4]),Vector(ridge[(i+1)*5])
        count = max(1,int((b-a).length/4.7))
        for k in range(count):
            tube([a.lerp(b,k/count),a.lerp(b,(k+.65)/count)],.34,seam,5,up=(0,0,1))
    export_part(name)


bezel('M4Pod',302,112,.18,11,12)
bezel('SVJPod',278,108,.23,14,17)
bezel('P1Pod',296,92,.12,9,7)

# The M4 source has an open recess over the centre vents. Cap it with
# a tapered dash speaker and a rolled edge just underneath the fascia.
def grille(inset, height):
    outline = [(-149,-749), (149,-749),(156,-741),(158,-717),
               (111,-589),(86,-577),(-86,-577),(-111,-589),
               (-158,-717),(-156,-741)]
    row = []
    for x,z in outline:
        x *= 1-inset/145
        z = -663+(z+663)*(1-inset/85)
        row.append((x,904-.19*(z+650)+height,z))
    return row


skin([grille(-3,-15),grille(-3,-4),grille(0,-2),grille(3,-1)],black)
skin([grille(4,-2),grille(5,-.5),grille(7,.2)],palm)
for j in range(30):
    z = -732+4.65*j
    w = 135-.30*(z+732)
    y = 904-.19*(z+650)+.5
    tube([(-w,y,z),(w,y,z)],.72,black,5)
export_part('M4Speaker')

dest = Path(__file__).resolve().parents[1]/'models'/'driver.glb'
bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_vertex_color='ACTIVE',
                          export_active_vertex_color_when_no_material=True,export_materials='NONE',
                          export_yup=True,export_animations=False,export_cameras=False)
print('Wrote',dest)
