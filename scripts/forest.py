"""Build near tree meshes and render matching distant crowns.
Run fir-atlas.mjs first, then Blender with --disable-autoexec, passing the
CC0 fir_tree_01_1k.blend path after --. No external scripts are evaluated.
"""
from math import pi,sin,cos
from pathlib import Path
import sys
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

base = Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(Path(sys.argv[-1]).resolve()), load_ui=False, use_scripts=False)
source = bpy.context.scene
scene = bpy.data.scenes.new('Northline forest')
bpy.context.window.scene = scene
parts = []


def part(mesh,name,texture,colour):
    # This .blend uses a three-component geometry-node attribute.
    # Transfer u and v explicitly before exporting ordinary GLB meshes.
    if not mesh.uv_layers.active:
        import numpy as np
        st=np.empty((len(mesh.loops),3),dtype=np.float32)
        mesh.attributes['UVMap'].data.foreach_get('vector',st.ravel())
        tex=mesh.uv_layers.new(name='st')
        tex.data.foreach_set('uv',st[:,:2].copy().ravel())
    if mesh.uv_layers.active:
        mesh.uv_layers.active.active_render=True
        print(name,'UV',mesh.uv_layers.active.name)
    mesh.name = name
    for face in mesh.polygons:
        face.use_smooth = True
        face.material_index = 0
    tint = mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
    for v in mesh.vertices:
        c = colour(v.co)
        tint.data[v.index].color = (*c,1)
    mesh.update()
    ob = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(ob)
    parts.append((ob,texture))
    print(name,len(mesh.vertices),'vertices',len(mesh.polygons),'polygons')
    return ob


def fir(index,key):
    src = source.objects['fir_tree_01_'+key+'_LOD2']
    needles = next(i for i,m in enumerate(src.data.materials) if m and m.name.endswith('_twig'))
    height = src.dimensions.z
    for leaf in (False,True):
        bm = bmesh.new()
        bm.from_mesh(src.data)
        discard = [f for f in bm.faces if (f.material_index==needles)!=leaf]
        bmesh.ops.delete(bm,geom=discard,context='FACES')
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
        bm.transform(Matrix.Scale(1/height,4))
        mesh = bpy.data.meshes.new('simplify')
        bm.to_mesh(mesh)
        bm.free()
        ob = bpy.data.objects.new('lod',mesh)
        scene.collection.objects.link(ob)
        dec = ob.modifiers.new('lod','DECIMATE')
        dec.ratio = min(1,(48000 if leaf else 27500)/max(1,sum(len(f.vertices)-2 for f in mesh.polygons)))
        graph = bpy.context.evaluated_depsgraph_get()
        simple = bpy.data.meshes.new_from_object(ob.evaluated_get(graph),preserve_all_data_layers=True,depsgraph=graph)
        bpy.data.objects.remove(ob,do_unlink=True)
        # Remove isolated slivers left by reductions on the dry twigs.
        clean=bmesh.new()
        clean.from_mesh(simple)
        bmesh.ops.delete(clean,geom=[f for f in clean.faces if f.calc_area()>.00042 and f.calc_center_median().z>.3 and not leaf],context='FACES')
        clean.to_mesh(simple)
        clean.free()
        simple.validate()
        simple.materials.clear()
        for attr in list(simple.color_attributes):
            simple.color_attributes.remove(attr)
        def light(p):
            x,y,z=p
            occlusion = .6+.67*min(1,5*(x*x+y*y)**.5+z*.65)
            return (.89*occlusion,1.34*occlusion,1.84*occlusion) if leaf else (1.38,1.36,1.33)
        part(simple,index+('Leaves' if leaf else 'Wood'),'needles' if leaf else 'bark',light)


fir('Fir','a')
fir('Silver','b')

# Two deciduous habitats. Spread the older trees over lateral forks and
# let young trees keep a dominant leader. Each branch carries a different
# set of shoots, with outer leaves brighter than the shaded interior.
def hardwood(name,seed,young):
    r=random.Random(seed).uniform
    verts,uvs,faces,sprays=[],[],[],[]
    up=Vector((0,0,1))
    def radial(a):
        return Vector((cos(a),sin(a),0))

    def stem(points,radii,n):
        dist=0
        direction=points[1]-points[0]
        a=direction.orthogonal().normalized()
        for j,p in enumerate(points):
            v=(points[min(j+1,len(points)-1)]-points[max(j-1,0)]).normalized()
            a=(a-v*a.dot(v)).normalized()
            b=v.cross(a)
            if j:
                dist+=(points[j]-points[j-1]).length
            start=len(verts)
            for k in range(n+1):
                theta=2*pi*k/n
                size=radii[j]*(1+.067*cos(3*theta+j*.38)+.031*sin(theta*7))
                verts.append(p+size*(a*cos(theta)+b*sin(theta)))
                uvs.append((k/n,dist*4.9))
                if k and j:
                    i=start+k
                    faces.append((i-n-2,i-n-1,i,i-1))

    base=radial(.68 if young else 3.9)
    def centre(f):
        return up*f+base*(.046*sin(f*5.7)-.108*f*f)+radial(1.54)*.012*sin(13*f)

    levels=[-.132,0,.049,.111,.19,.238,.301,.39,.48,.57,.66,.72,.81,.885]
    stem([centre(z) for z in levels],[(.015 if young else .022)*(.99-z)**.98*(1+max(0,.094-z)*6) for z in levels],13)
    for i in range(8):
        d=radial(i*.79+r(-.24,.24))
        stem([centre(.111),centre(.028)+d*.024,d*r(.05,.09)-up*.026],[.008,.012,.002],6)

    def limb(p,aim,l,girth,step):
        d=aim.normalized()
        a=radial(r(0,2*pi))
        mid=p+(d+.17*a)*l*.49
        end=p+d*l
        if step>0:
            stem([p,mid,end],[girth,girth*.8,girth*.46],6 if step==3 else 4)
            phase=r(0,6.28)
            for k in range(3):
                side=radial(phase+k*2.39)
                child=d*.84+side*r(.39,1.27)+up*r(-.22,.68)
                if end.z>.73: child.z*=.62
                if end.xy.length>.255: child.xy*=.66
                start=mid.lerp(end,r(.1,.84)) if k==1 else end
                limb(start,child,l*r(.51,.81),girth*.52,step-1)
        else:
            for i in range(4):
                phi=2.4*i+r(-.81,.81)
                f=radial(phi)*.87+d+up*r(-1.05,.56)
                length=r(.06,.125)
                sprays.append((p.lerp(end,r(.11,1)),f.normalized()*length,phi))

    steps=14 if young else 12
    for i in range(steps):
        f=i/(steps-1)
        z=.24+.561*f if young else .173+.605*f
        phi=i*2.4+r(-.62,.62)
        d=radial(phi)*r(.82,1.18)+up*r(.51,1.61)
        if young: d.z*=1.41
        limb(centre(z),d,(.126 if young else .16)*r(.86,1.16)*(1-.52*f),.0112*(1-.7*f),3)

    def emit(suffix,tex,colour):
        mesh=bpy.data.meshes.new(name+suffix)
        mesh.from_pydata(verts,[],faces)
        layer=mesh.uv_layers.new()
        for loop in mesh.loops:
            layer.data[loop.index].uv=uvs[loop.vertex_index]
        part(mesh,name+suffix,tex,colour)
        verts.clear()
        uvs.clear()
        faces.clear()

    emit('Wood','bark',lambda v:(1.38,1.37,1.28) if not young else (2.04,2.1,2.04))
    for p,v,a in sprays:
        across=radial(a+pi/2)
        across.z=r(-.82,.82)
        across=across.normalized()*v.length*r(.34,.58)
        tile=int(r(0,3))
        start=len(verts)
        for j in range(3):
            h=j*.5
            q=p+v*h+up*(.016 if j==1 else 0)
            for side in range(2):
                verts.append(q+across*(2*side-1))
                uvs.append(((tile+side)/3,.5+.5*h))
            if j:
                b=start+j*2
                faces.append((b-2,b-1,b+1,b))

    def light(p):
        t=min(1,p.xy.length*1.55+p.z*.47)
        v=.23+t*t*1.28
        return (.89*v,1.27*v,1.58*v) if not young else (1.14*v,1.25*v,1.42*v)
    emit('Leaves','branches',light)


hardwood('Oak',8279,False)
hardwood('Ash',3189,True)

# Export only geometry, UVs and occlusion. Runtime materials are shared.
for ob,_ in parts:
    ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(base/'models'/'forest.glb'),export_format='GLB',
    export_texcoords=True,use_selection=True,use_active_scene=True,export_vertex_color='ACTIVE',
    export_active_vertex_color_when_no_material=True,export_materials='NONE',
    export_yup=True,export_animations=False,export_cameras=False)
for ob,tex in parts:
    mat=bpy.data.materials.new(ob.name)
    mat.use_nodes=True
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    img=nodes.new('ShaderNodeTexImage')
    img.image=bpy.data.images.load(str(base/'public'/'assets'/'alpine'/(tex+'.webp')),check_existing=True)
    tint=nodes.new('ShaderNodeVertexColor')
    tint.layer_name='Tint'
    product=nodes.new('ShaderNodeMixRGB')
    product.blend_type='MULTIPLY'
    product.inputs[0].default_value=1
    links.new(img.outputs[0],product.inputs[1])
    links.new(tint.outputs[0],product.inputs[2])
    surface=nodes.get('Principled BSDF')
    surface.inputs['Roughness'].default_value=.94
    surface.inputs['Specular IOR Level'].default_value=.08
    links.new(product.outputs[0],surface.inputs['Base Color'])
    if tex!='bark':
        links.new(img.outputs[1],surface.inputs['Alpha'])
        links.new(product.outputs[0],surface.inputs['Emission Color'])
        surface.inputs['Emission Strength'].default_value=.29
    ob.data.materials.append(mat)
    # Two conifers each have .6 units, broadleaves each have 1.1.
    ob.location=({'Fir':-1.4,'Silver':-.8,'Oak':.05,'Ash':1.15}[ob.name.replace('Wood','').replace('Leaves','')],0,-.5)
    ob.scale=(.955,)*3

bpy.ops.object.camera_add(location=(0,-5,0),rotation=(pi/2,0,0))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=3.4
scene.world=bpy.data.worlds.new('Cloud')
scene.world.color=(.89,.94,1)
bpy.ops.object.light_add(type='SUN',rotation=(.71,-.45,0))
bpy.context.object.data.energy=2.45
bpy.context.object.data.angle=.27
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.max_bounces=1
scene.cycles.transparent_max_bounces=32
scene.render.resolution_x,scene.render.resolution_y=2720,800
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.view_settings.view_transform='Standard'
scene.render.filepath=str(Path(sys.argv[-1]).resolve().parent/'trees.png')
bpy.ops.render.render(write_still=True)
