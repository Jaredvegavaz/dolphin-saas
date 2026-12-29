import bpy,sys,math,numpy as np
from mathutils import Vector
import sculpt,json,os
# Shape, colours and finish of the current dolphin; LOOK tries another one without touching it.
L=json.load(open(os.environ.get('LOOK') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'jade.json')))
sculpt.POSE.update({k:[tuple(q) for q in v] if isinstance(v[0],list) else tuple(v) for k,v in L.get('pose',{}).items()})
out,W,samples,res=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]); az=float(sys.argv[5]) if len(sys.argv)>5 else 32
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def srgb(h): 
    c=[int(h[i:i+2],16)/255 for i in(1,3,5)]; return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
def mat(name,color,rough=.3,coat=.4,sss=.0,attr=False,col2=None):
    m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=srgb(color);b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.12
    b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Radius'].default_value=(.12,.16,.2)
    if attr:
        a=nt.nodes.new('ShaderNodeAttribute');a.attribute_name='paint';nt.links.new(a.outputs['Color'],b.inputs['Base Color'])
    return m
black=mat('eye',L.get('iris','#0B0F16'),.08,1);white=mat('glint','#FFFFFF',.2,0);white.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(1,1,1,1);white.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=1.2
def ball(p,r,m,s=(1,1,1),rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=r,location=p,rotation=rot);x=bpy.context.object;x.scale=s;bpy.ops.object.shade_smooth();x.data.materials.append(m)

TURN=float(sys.argv[7]) if len(sys.argv)>7 else 0.
HIDE=float(sys.argv[8]) if len(sys.argv)>8 else 0.
WAVE=float(sys.argv[9]) if len(sys.argv)>9 else 0.
SWING=float(sys.argv[10]) if len(sys.argv)>10 else 0.
KIND=sys.argv[6] if len(sys.argv)>6 else 'dolphin'
if KIND=='dolphin':
    V,F,b=sculpt.build(res,dict(sculpt.hello(WAVE,SWING,TURN>.5) if WAVE else sculpt.hiding(HIDE),yaw=.62*(1-2*TURN)))
    me=bpy.data.meshes.new('d');me.from_pydata(V.tolist(),[],F.tolist());me.update()
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    top,low,belly=[np.array(srgb(c)[:3]) for c in L.get('paint',['#45B8F2','#0F86D0','#F7FBFF'])]
    k=np.clip((V[:,2]+1.2)/2.4,0,1)[:,None]; blue=low*(1-k)+top*k
    w=1/(1+np.exp(-np.clip(b/.012,-40,40)))[:,None]; col=blue*(1-w)+belly*w
    eye=sculpt.surface([.86,2,.47],[0,-1,0],dict(sculpt.POSE,flip=[(.4,.1,.1,.05)]*3)); print('eye',eye)
    at=me.color_attributes.new('paint','FLOAT_COLOR','POINT');at.data.foreach_set('color',np.c_[col,np.ones(len(col))].ravel())
    o=bpy.data.objects.new('d',me);sc.collection.objects.link(o);me.materials.append(mat('vinyl','#ffffff',*L.get('mat',[.34,.35,.12]),True))
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam
a=math.radians(az);e=math.radians(6);R=12
C=Vector((.05,0,-.05));cam.location=C+Vector((R*math.sin(a)*math.cos(e),R*math.cos(a)*math.cos(e)*1,R*math.sin(e)))
cam.rotation_euler=(C-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=112
if KIND=='dolphin':
    for s in(1,-1):
        p=np.array([eye[0],eye[1]*s,eye[2]])
        ball(p-np.array([0,s*.035,0]),L.get('eye',.158),black,(1,.52,1.14))
        v=(cam.location-Vector(p)).normalized()
        ball(np.array(p)+np.array([.042,s*.020,.066])*L.get('eye',.158)/.158,.041*L.get('eye',.158)/.158*L.get('glint',1),white); ball(np.array(p)+np.array([-.045,s*.026,-.055])*L.get('eye',.158)/.158,.019*L.get('eye',.158)/.158*L.get('glint',1),white)
def area(loc,size,power,color=(1,1,1)):
    l=bpy.data.lights.new('l','AREA');l.size=size;l.energy=power;l.color=color;x=bpy.data.objects.new('l',l);sc.collection.objects.link(x);x.location=loc;x.rotation_euler=(C-Vector(loc)).to_track_quat('-Z','Y').to_euler()
# camera looks from +y; screen right is -x there, so the picture is mirrored later
area((2.5,5,6),3.2,330);area((6,4,.5),4,95,(.9,.97,1));area((-5,-3,3),4.5,85,(.75,.93,1));area((0,3,-5),6,130,(.8,.95,1))
if KIND=='dolphin' and TURN:
    # turn around the vertical axis: 0 looks to one side, 1 to the other
    hub=bpy.data.objects.new('hub',None);sc.collection.objects.link(hub);hub.location=(.05,0,0);bpy.context.view_layer.update()
    for x in list(sc.collection.all_objects):
        if x.type=='MESH': x.parent=hub;x.matrix_parent_inverse=hub.matrix_world.inverted()
    hub.rotation_euler=(0,0,math.radians(TURN*(180-2*az)))
w_=bpy.data.worlds.new('w');sc.world=w_;w_.use_nodes=True;w_.node_tree.nodes['Background'].inputs[0].default_value=(.75,.88,1,1);w_.node_tree.nodes['Background'].inputs[1].default_value=.42
sc.render.engine='CYCLES';sc.cycles.samples=samples;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=W;sc.view_settings.view_transform='Standard';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=out;bpy.ops.render.render(write_still=True)
