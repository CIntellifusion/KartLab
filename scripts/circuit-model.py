"""Build a self-contained GLB diorama from the same geometry as the simulator."""
from pathlib import Path
import json
import sys
import numpy as np
from scipy.spatial import cKDTree
import trimesh as tm

root = Path(__file__).resolve().parents[1]
code = sys.argv[1]
assert code in ('xingang','shanghai')
blue = code=='xingang'
track = json.loads((root/'src/tracks'/code/'track.json').read_text())
p = np.array(track['points'])
center = p[:-1,2]+1j*p[:-1,3]
half = p[:-1,4]/2
arrow = np.roll(center,-1)-np.roll(center,1)
arrow /= np.abs(arrow)
normal = 1j*arrow
s = p[:-1,1]
n = len(s)
rng = np.random.default_rng(831 if blue else 921)
scene = tm.Scene()
road = cKDTree(np.c_[center.real, center.imag])

def add(name, parts):
    if not parts: return
    mesh = tm.util.concatenate(parts) if isinstance(parts,list) else parts
    scene.add_geometry(mesh, geom_name=name,node_name=name)

def colorize(mesh,color):
    mesh.visual.vertex_colors = np.array([*bytes.fromhex(color),255],dtype=np.uint8)
    return mesh

def box(loc, y, size, color, yaw=0):
    mesh = tm.creation.box(size)
    if yaw: mesh.apply_transform(tm.transformations.rotation_matrix(-yaw,[0,1,0]))
    return colorize(mesh.apply_translation([loc.real,y,loc.imag]),color)

def strip(name, a, b, top, bottom, colors):
    verts = np.vstack([np.c_[x.real,np.full(n,h),x.imag] for x,h in [(a,top),(b,bottom)]])
    i = np.arange(n)
    j = (i+1)%n
    faces = np.r_[np.c_[i,i+n,j],np.c_[j,i+n,j+n]]
    mesh = tm.Trimesh(verts,faces,process=False)
    if mesh.face_normals[:,1].mean()<0: mesh.invert()
    if isinstance(colors,str): colorize(mesh,colors)
    else: mesh.visual.face_colors = np.array([[*bytes.fromhex(c),255] for c in colors]*2,dtype=np.uint8)
    add(name,mesh)

strip('asphalt',center-normal*half,center+normal*half,0,0,'363d47')
for k,side in enumerate((-1,1)):
    out = normal*side
    edge = center+out*half
    strip('edge'+str(k),edge-out*.26,edge-out*.11,.053,.053,'e3e8ec')
    strip('shoulder'+str(k),edge,edge+out*.48,-.01,-.045,'768590')
    painted = np.zeros(n,dtype=bool)
    for direction,a,b in track.get('curbs',[]):
        if direction==side: painted |= (p[:-1,0]>=a)&(p[:-1,0]<b)
    colors = ['394550' if not on else ('e7e9df' if a%3>1.5 else ('368fcc' if blue else 'ce573d')) for a,on in zip(s,painted)]
    strip('curbs'+str(k),edge-out*.72,edge-out*.26,.027,.042,colors)
    wall = edge+out*.23
    colors = ['cdd8e1' if a%10>5 else ('257ab1' if blue else '161d26') for a in s]
    strip('rail'+str(k),wall,wall,.61,-.07,colors)
    strip('cap'+str(k),wall,wall+out*.46,.61,.61,colors)
    strip('back'+str(k),wall+out*.46,wall+out*.46,-.07,.61,colors)

pos = center[0]
a = np.angle(arrow[0])
stripe = []
for i in range(2):
    for j in range(16):
        r = pos+arrow[0]*(i-.5)*.34+normal[0]*(j-7.5)*half[0]/8
        stripe.append(box(r,.07,(.34,.025,half[0]/8),'ebe9df' if (i+j)%2 else '141820',a))
add('timing_stripe',stripe)
props = []
if blue:
    post = pos-normal[0]*(half[0]+.44)
    props += [box(post,2.35,(.24,4.7,.24),'9bacb9',a),
              box(post+normal[0]*2.75,4.56,(.22,.19,5.6),'b1c1ca',a),
              box(post+normal[0]*4.12,4.02,(.34,.85,2.72),'121c26',a)]
    for i in range(6):
        props.append(box(post+normal[0]*(3.27+i*.34)-arrow[0]*.19,4.02,(.06,.25,.15),'e8ad43',a))
else:
    near = pos+normal[0]*(half[0]+.5)
    props += [box(near,1.55,(.17,3.1,.17),'8b98a6',a),
              box(near,2.96,(.25,1.06,1.54),'28394b',a),
              box(near-arrow[0]*.15,2.96,(.05,.78,1.23),'3ff799',a)]
for i in np.searchsorted(s,np.arange(12,s[-1],38)):
    for side in [1,-1]:
        at = center[i]+normal[i]*side*(half[i]+1.8)
        if road.query([at.real,at.imag])[0] < half[i]+1.2: continue
        props += [box(at,2.7,(.1,5.4,.1),'78828d'),
                  box(at,5.38,(1.03,.28,.52),'a5bfd1',np.angle(arrow[i]))]
        break
add('lights_and_timing',props)
# Distribute illustrative scenery only in areas outside the driving surface.
lo = p[:,2:4].min(axis=0)
hi = p[:,2:4].max(axis=0)
mid = (lo+hi)/2
base = complex(*mid)
add('grass',box(base,-.24,(hi[0]-lo[0]+29,.32,hi[1]-lo[1]+29),'28443d' if blue else '343c45'))
trees,trunks,blocks = [],[],[]
used = []
for x,z in rng.uniform(lo-9,hi+9,(1400,2)):
    at = x+1j*z
    dist,i = road.query([x,z])
    if dist<half[i]+4.35 or dist>14 or any(abs(at-b)<r for b,r in used):continue
    if not blue and dist>10.5 and rng.random()<.43:
        yaw = np.angle(arrow[i])
        h = rng.uniform(2,4)
        blocks.extend([box(at,h/2,(7.55,h,3.2),'4a606c',yaw),
            box(at,h,(7.8,.15,3.48),'718391',yaw),
            box(at+normal[i]*1.61,h*.65,(6.55,h*.29,.08),'203743',yaw)])
        used.append((at,8.6))
    elif blue or rng.random()<.25:
        r = rng.uniform(1.35,2.55)
        h = r*rng.uniform(1.25,2)
        crown = tm.creation.icosphere(subdivisions=1,radius=r)
        crown.apply_scale([1,1.22,1])
        trees.append(colorize(crown.apply_translation([x,h,z]),rng.choice(['24554c','346251','356155','254940'])))
        trunks.append(box(at,h/2,(.32,h,.32),'353d3e'))
        used.append((at,3.6))
    if len(used)>145:break
add('trees',trees)
add('trunks',trunks)
add('buildings',blocks)
meta = next(t for t in json.loads((root/'src/tracks/config.json').read_text()) if t['id']==code)
path = root/'docs'/meta['folder']/('track-'+meta['code']+'.glb')
scene.export(path)
check = tm.load_scene(path)
assert 'asphalt' in check.geometry
print(path.name, len(check.geometry),'meshes',path.stat().st_size,'bytes')
