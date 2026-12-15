"""Build individual editable assets with BlenderCLI 0.4.0. Usage: blendercli models.py bridge"""
from pathlib import Path
from math import atan2, atan, cos, pi, sin, tau
import sys
import json
import bpy
import bl_shape as shape
from mathutils import Vector

job = sys.argv[1]
root = Path(__file__).resolve().parent
out = root / 'out' / job
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
palette = {
    'Lacquer':'d3381d', 'Shadow red':'982515', 'Bronze':'392e26', 'Gilt':'e6ad4f',
    'Cedar':'99522e', 'Heartwood':'7c4123', 'Oak':'532e22', 'Granite':'958c77',
    'Lichen':'68695a', 'Paper':'ffca75', 'Porcelain':'fff4db', 'Cinnabar':'ff4610',
    'Silk':'ffc797','Eye':'1d2224','Pollen':'ffae13','Rose':'f47799','Blush':'ffa6bd','Cream':'ffe0d6'
}
def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.diffuse_color = [pow(c/255,2.2) for c in bytes.fromhex(palette[name])] + [1]
    m.roughness = .35 if name in ('Gilt','Lacquer') else .78
    m.metallic = .46 if name in ('Gilt','Bronze') else 0
    shader=m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value=m.diffuse_color
    shader.inputs["Roughness"].default_value=m.roughness
    shader.inputs["Metallic"].default_value=m.metallic
    return m

def finish(obj, paint, bevel=0):
    obj.data.materials.append(material(paint))
    if bevel:
        for p in obj.data.polygons:
            p.use_smooth = False
        edge = obj.modifiers.new('Worn edges', 'BEVEL')
        edge.width = bevel
        edge.segments = 4
        edge.harden_normals = True
        obj.modifiers.new('Face normals','WEIGHTED_NORMAL')
    return obj

def block(name, location, dims, paint, bevel=.009, yaw=0, pitch=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=location)
    part=bpy.context.object
    part.name=name
    for v in part.data.vertices:
        v.co = Vector([a*b for a,b in zip(v.co,dims)])
    part.rotation_euler=(0,pitch,yaw)
    return finish(part,paint,bevel)

def profile(name, rows, paint, location=(0,0,0), sides=40, steps=1, bevel=0):
    sections=[(z,r,-r,r) for z,r in rows]
    if name in bpy.data.objects:
        name+=f"_{len(scene.objects)}"
    obj=shape.make_mesh(name,*shape.loft(sections,segments=sides,steps=steps))
    if sides >= 24 and not bevel:
        for face in obj.data.polygons:
            face.use_smooth = abs(face.normal.z) < .98
    obj.location=location
    return finish(obj,paint,bevel)

def oval(name, loc, size, paint):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=24,location=loc)
    part=bpy.context.object
    part.name=name
    part.scale=size
    for face in part.data.polygons:
        face.use_smooth=True
    return finish(part,paint)

def arch(x):
    return .56 + 1.18*(1-(x/4.5)**2)

def beam(name, y, z, width, height, paint):
    # Sweep the constant rectangular timber section along X, following the deck parabola.
    vertices=[]
    faces=[(3,2,1,0)]
    sections=112
    for i in range(sections+1):
        x=-4.5+9*i/sections
        for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            vertices.append((x,y+a*width/2,arch(x)+z+b*height/2))
        if i:
            for j in range(4):
                a,b=4*i+j,4*i+(j+1)%4
                faces.append((a-4,b-4,b,a))
    faces.append(tuple(range(4*sections,4*sections+4)))
    return finish(shape.make_mesh(name if name not in bpy.data.objects else name+" far",vertices,faces),paint,min(.018,height*.15))

def bridge():
    for i in range(50):
        x=(i-24.5)*.18
        slope=atan(-2*1.18*x/4.5**2)
        block('Plank',(x,0,arch(x)-.056),(.177/cos(slope),2.17,.11),
              'Heartwood' if i%4==0 else 'Cedar',.007,pitch=-slope)
    for side in [-1,1]:
        y=side*1.02
        beam('Arch girder',y,-.22,.22,.28,'Oak')
        beam('Black edging',y,-.085,.26,.085,'Bronze')
        beam('Skirting',y,.035,.166,.095,'Shadow red')
        beam('Midrail',y,.425,.096,.102,'Lacquer')
        beam('Handrail',y,.902,.145,.14,'Lacquer')
        for i in range(-8,9):
            x=i*.54
            z=arch(x)
            if i%4:
                block('Baluster',(x,y,z+.457),(.095,.094,.876),'Lacquer')
                block('Tie',(x,y,z+.43),(.128,.121,.119),'Shadow red')
            else:
                profile('Pillar'+str(side)+'_'+str(i),[(-.06,.13),(1.05,.13)],'Lacquer',(x,y,z),48)
                for start,h,r,metal in [(0,.14,.142,'Bronze'),(.14,.035,.146,'Gilt'),(.97,.16,.14,'Bronze'),(1.11,.05,.144,'Gilt')]:
                    profile('Collar',[(start,r),(start+h,r)],metal,(x,y,z))
                profile('Giboshi',[(1.16,.105),(1.173,.111),(1.18,.11),(1.187,.083),(1.2,.08),(1.23,.104),(1.27,.119),(1.304,.12),(1.34,.105),(1.38,.065),(1.42,.031),(1.46,.009)],'Gilt',(x,y,z),48,4)
            if i%4==0:
                oval('Boss',(x,y+side*.128,z+.67),(.066,.016,.066),'Gilt')
                oval('Inset',(x,y+side*.143,z+.67),(.038,.009,.038),'Bronze')
            else:
                oval('Pin',(x,y+side*.06,z+.43),(.023,.009,.023),'Gilt')
            if i%2==0:
                oval('Roundel',(x,y+side*.132,z-.2),(.088,.022,.088),'Gilt')
                oval('Stud',(x,y+side*.149,z-.2),(.045,.017,.045),'Bronze')
        for x in [-3.86,-2.82,2.82,3.86]:
            h=arch(x)-.32
            block('Pier',(x,y*.91,h/2-.14),(.25,.26,h+.28),'Oak')
            block('Foot',(x,y*.91,.08),(.37,.38,.22),'Granite')
            block('Corbel',(x,y*.91,h-.05),(.47,.34,.155),'Heartwood',pitch=.115*x)

def lantern():
    profile('Plinth',[(0,.46),(.14,.46),(.17,.42),(.22,.42),(.26,.32)],'Granite',sides=6,bevel=.011)
    profile('Pedestal',[(.26,.23),(.29,.295),(.33,.293),(.365,.211),(.41,.18),(.47,.159),(.58,.139),(.71,.13),(.8,.137),(.85,.157),
                        (.87,.218),(.915,.219),(.934,.177),(.97,.23)],'Granite',steps=2)
    profile('Window sill',[(.96,.271),(1,.355),(1.08,.355),(1.1,.318)],'Lichen',sides=6,bevel=.008)
    profile('Light',[(1.10,.258),(1.42,.258)],'Paper',sides=6,bevel=.003)
    for i in range(6):
        a=i*tau/6
        block('Upright',(.26*cos(a),.26*sin(a),1.26),(.049,.047,.33),'Bronze',.004,a)
        a+=pi/6
        for t in [-.042,.042]:
            block('Lattice',(.229*cos(a)-t*sin(a),.229*sin(a)+t*cos(a),1.26),(.009,.01,.32),'Bronze',.001,a)
        for z in [1.206,1.314]:
            block('Transom',(.23*cos(a),.23*sin(a),z),(.009,.26,.01),'Bronze',.001,a)
    profile('Lintel',[(1.42,.292),(1.47,.318)],'Granite',sides=6,bevel=.006)
    roof=profile('Canopy',[(1.46,.417),(1.5,.553),(1.53,.564),(1.55,.413),(1.573,.342),(1.615,.253),(1.652,.194),(1.69,.147),(1.72,.113)],
            'Lichen',sides=6,bevel=.003)
    # The six roof corners turn up. Intermediate vertices keep the eave between them low.
    import bmesh
    bm=bmesh.new()
    bm.from_mesh(roof.data)
    bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<1e-5],cuts=9,use_grid_fill=True)
    for v in bm.verts:
        r=v.co.xy.length
        v.co.z+=.047*max(0,(r-.46)/.104)**2
    bm.to_mesh(roof.data)
    bm.free()
    for i in range(6):
        a=i*tau/6
        block('Hip',(.288*cos(a),.288*sin(a),1.619),(.353,.043,.045),'Granite',.012,a,.424)
        block('Eave',(.496*cos(a),.496*sin(a),1.571),(.143,.046,.046),'Granite',.01,a,-.38)
    profile('Jewel',[(1.72,.111),(1.75,.116),(1.775,.06),(1.814,.098),(1.86,.091),(1.92,.026),(1.95,.008)],'Granite',steps=2)

def koi():
    # Nose along local +X. Rotate loft axes from (breadth, height, length).
    rows=[(-.39,.013,-.023,.023),(-.32,.026,-.031,.043),(-.22,.041,-.049,.068),
          (-.12,.059,-.073,.088),(.015,.076,-.098,.103),(.107,.084,-.101,.108),
          (.21,.079,-.089,.094),(.29,.063,-.071,.063),(.34,.041,-.052,.032),(.37,.018,-.038,.005)]
    verts,faces=shape.loft(rows,segments=88,steps=18)
    body=finish(shape.make_mesh('Kohaku',verts[:,[2,0,1]],faces),'Porcelain')
    for face in body.data.polygons:
        face.use_smooth = True
    body.data.materials.append(material('Cinnabar'))
    for face in body.data.polygons:
        x,y,z=face.center
        edge=.012*sin(x*85+y*32)+.007*sin(y*110+z*50)
        if z>-.052 and any(((x-cx+edge)/rx)**2+((y-cy)/ry)**2<1 for cx,cy,rx,ry in [
            (.27,0,.079,.102),(.1,.047,.077,.1),(-.033,-.055,.072,.099),(-.214,0,.079,.065)]):
            face.material_index=1
    oval('Lip',(.366,0,-.024),(.012,.028,.01),'Silk')
    for s in [-1,1]:
        whisker=profile('Barbel'+str(s),[(0,.004),(.039,.003),(.075,.0009)],'Silk',(.364,.021*s,-.023),16)
        whisker.rotation_euler=(-s*.38,-2.2,0)
        oval('Iris',(.288,.058*s,.019),(.015,.01,.015),'Gilt')
        oval('Pupil',(.292,.069*s,.022),(.01,.005,.01),'Eye')
        oval('Fin',(.084,s*.122,-.032),(.094,.041,.006),'Silk').rotation_euler.z=-s*.93
        oval('Ventral',(-.135,s*.067,-.04),(.063,.026,.006),'Silk').rotation_euler.z=-s*.56
        tail=profile('Fork'+str(s),[(0,.017),(.075,.047),(.149,.038),(.252,.003)],'Silk',(-.35,0,0),32,5)
        tail.rotation_euler.y=-pi/2+s*.43
        tail.scale.y=.18
        for v in tail.data.vertices:
            v.co.x+=s*.018*sin(19*v.co.z)
    oval('Dorsal',(-.065,0,.093),(.139,.006,.029),'Porcelain')

def lotus():
    for ring,(count,angle,length,paint) in enumerate([(10,1.29,.183,'Rose'),(9,.93,.159,'Blush'),(7,.61,.135,'Cream')]):
        for i in range(count):
            yaw=tau*i/count+ring*.43+.038*sin(7*i)
            obj=profile(f'Whorl{ring}_{i}',[(0,.008),(.37*length,.045),(.69*length,.041),(length,.002)],
                        paint,(.012*cos(yaw),.012*sin(yaw),.012),28,5)
            for v in obj.data.vertices:
                v.co.x=v.co.x*.14-.025*(v.co.z/length)**3-5*v.co.y**2
            obj.rotation_euler=(0,angle+.065*sin(i*4),yaw)
    profile('Receptacle',[(.004,.01),(.026,.025),(.061,.033),(.073,.031)],'Pollen',sides=48,steps=3)
    oval('Seed pod',(0,0,.084),(.039,.039,.026),'Pollen')
    for i in range(16):
        a=i*tau/16
        oval('Stamen',(.046*cos(a),.046*sin(a),.085),(.005,.005,.038+.005*cos(4*i)),'Pollen')

palette.update({'Tile':'353a41','Ridge':'565961','Lime':'fff6df','Red silk':'f3240e','Thread':'ff7132',
                'Carmine':'912719','Carving':'d6c3a6','Green bronze':'396055'})

def silk():
    shade=profile('Shade',[(-.28,.14),(-.23,.245),(-.13,.319),(0,.344),(.13,.319),(.23,.245),(.28,.14)],'Red silk',sides=192,steps=8)
    for vertex in shade.data.vertices:
        x,y,z=vertex.co
        fold=.0045*(1-cos(24*atan2(y,x))) * (1-(z/.28)**2)
        vertex.co.x*=1+fold
        vertex.co.y*=1+fold
    for i in range(24):
        angle=tau*i/24
        rib=profile('Thread',[(-.272,.004),(.272,.004)],'Thread',sides=16)
        # Follow the shade surface in narrow sections.
        coords,faces=shape.loft([(z,.003,-.003,.003,r) for z,r in
          [(-.27,.163),(-.23,.245),(-.13,.319),(0,.344),(.13,.319),(.23,.245),(.27,.163)]],segments=16,steps=5)
        rib.data.clear_geometry()
        rib.data.from_pydata(coords.tolist(),[],faces)
        rib.rotation_euler.z=angle
    profile('Cord',[(.3,.009),(.71,.009)],'Gilt')
    for sign in [-1,1]:
        profile('Ferrule',[(sign*.313-.047,.09),(sign*.313,.131),(sign*.313+.047,.09)],'Gilt',sides=32,steps=3)
    for z,r in [(0,.345),(.217,.26),(-.217,.26)]:
        profile('Ribbon',[(z-.009,r+.008),(z+.009,r+.008)],'Gilt',sides=48)
    profile('Knot',[(-.456,.016),(-.416,.043),(-.358,.019)],'Gilt',steps=4)
    for i in range(15):
        a=i*tau/15
        profile('Tassel',[(-.79+.014*sin(7*a),.009),(-.5,.007),(-.433,.006)],'Red silk',
                (.026*cos(a),.026*sin(a),0),16,3).rotation_euler=(.03*sin(a),.025*cos(a),0)

def canopy():
    # A hexagonal skirt with a concave rise and lifted tips requires angularly varying sections.
    verts=[]
    faces=[]
    n=6*48
    rows=60
    def point(row,k):
        t=row/rows
        sector=k//48
        u=k%48/48
        a,b=sector*pi/3,(sector+1)*pi/3
        r=.1+3.03*t
        x,y=[r*((1-u)*fn(a)+u*fn(b)) for fn in (cos,sin)]
        lift=.46*(2*u-1)**4*t**4
        return Vector((x,y,4.26+1.47*(1-t)**2.2+lift-.017*t*t*sin(pi*k/3)**2))
    for row in range(rows+1):
        for k in range(n):
            verts.append(point(row,k))
            if row:
                i,j=n*row+k,n*row+(k+1)%n
                faces.append((i-n,i,j,j-n))
    # Offset vertically to preserve sharp valleys under the lifted hip tiles.
    first=len(verts)
    verts.extend([p-Vector((0,0,.12)) for p in verts])
    faces.extend([tuple(index+first for index in reversed(face)) for face in faces])
    for k in range(n):
        a,b=k,(k+1)%n
        faces.append((a,b,b+first,a+first))
        a+=rows*n
        b+=rows*n
        faces.append((b,a,a+first,b+first))
    finish(shape.make_mesh('Swooping tiles',verts,faces),'Tile')
    for k in range(0,n,3):
        ridge=k%48==0
        points=[point(row,k) for row in range(4,rows+1)]
        if ridge:
            points.extend([points[-1]+Vector((.106*cos(k*pi/144),.106*sin(k*pi/144),.19))])
        else:
            # Project rolled tile ends past the fascia with a flared ceramic lip.
            rim=points[-1]
            direction=(rim-points[-2]).normalized()
            points.extend(rim+direction*d for d in (.025,.031,.058,.065,.07))
        vertices=[]
        quads=[]
        sides=32 if ridge else 24
        axis=Vector((-points[-1].y,points[-1].x,0)).normalized()
        for i,p in enumerate(points):
            tangent=(points[min(len(points)-1,i+1)]-points[max(i-1,0)]).normalized()
            cross=tangent.cross(axis).normalized()
            for j in range(sides):
                a=tau*j/sides
                radius=.068
                if not ridge:
                    # Overlapping collars follow the roof slope every five courses.
                    radius=.035*(.3+.7*(i+4)/rows)
                    radius*=1+.16*(i%5==0)
                    if i>rows-4:
                        radius=(.037,.045,.045,.041,.032)[i-(rows-3)]
                vertices.append(p+radius*(axis*cos(a)+cross*sin(a)))
                if i:
                    l,m=i*sides+j,i*sides+(j+1)%sides
                    quads.append((l-sides,m-sides,m,l))
        quads.extend([tuple(reversed(range(sides))),tuple(range(len(vertices)-sides,len(vertices)))])
        roll=finish(shape.make_mesh('Roll'+str(k),vertices,quads),'Ridge')
        for face in roll.data.polygons:
            face.use_smooth=len(face.vertices)==4
    profile('Spire',[(5.47,.235),(5.67,.24),(5.74,.15),(5.77,.19),(5.82,.19),(5.87,.103),
                     (5.99,.182),(6.13,.11),(6.28,.009)],'Ridge',sides=32,steps=3)

def pavilion():
    profile('Dais',[(0,2.55),(.17,2.55),(.185,2.43),(.34,2.43),(.356,2.34),(.53,2.34)],'Carving',sides=6,bevel=.014)
    for i in range(6):
        a=i*pi/3
        x,y=2.05*cos(a),2.05*sin(a)
        profile('Post',[(.53,.125),(3.96,.114)],'Carmine',(x,y,0),32)
        profile('Base',[(.53,.206),(.63,.206),(.66,.181),(.73,.159)],'Granite',(x,y,0),24,2)
        for z in [.76,3.5,3.71]:
            profile('Ring',[(z,.13),(z+.043,.13)],'Gilt',(x,y,0),24)
        for z,w,paint in [(3.76,.47,'Carmine'),(3.91,.65,'Green bronze'),(4.06,.85,'Carmine')]:
            block('Bracket',(x,y,z),(w,.21,.155),paint,.013,a)
            block('Bracket',(x,y,z+.021),(.21,w,.136),paint,.009,a)
        a+=pi/6
        def panel(u,z,w,h,paint,depth=.073):
            block('Fretwork',(1.775*cos(a)-u*sin(a),1.775*sin(a)+u*cos(a),z),
                  (depth,w,h),paint,.005,a)
        panel(0,3.86,2.08,.298,'Carmine',.21)
        panel(0,3.75,2.08,.026,'Gilt',.22)
        panel(0,4.085,2.53,.193,'Green bronze',.28)
        for rail in [True,False]:
            if rail and i in [1,4]:
                continue
            z=.75 if rail else 3.45
            for dz in [-.19,.19]:
                panel(0,z+dz,2.03,.079,'Carmine',.116)
            for j in range(7):
                u=(j-3)*.262
                panel(u-.131,z,.033,.35,'Carmine')
                panel(u,z+.054,.162,.029,'Carmine')
                panel(u+.068,z-.06,.029,.244,'Carmine')
                panel(u-.068,z+.113,.029,.111,'Carmine')
            panel(.917,z,.033,.35,'Carmine')
    canopy()
    for i in range(6):
        a=i*pi/3
        # Cap blocks carry the lifted hip on each stack of interlocking arms.
        block('Bearing',(2.05*cos(a),2.05*sin(a),4.24),(.44,.31,.29),'Green bronze',.012,a)
        block('Hip support',(2.25*cos(a),2.25*sin(a),4.35),(1.0,.166,.16),'Carmine',.012,a)

def wall():
    # Extrude circular and octagonal openings through the actual wall.
    for i in [-1,0,1]:
        n=192 if not i else 16
        r=1.38 if not i else .85
        cx=i*3.52
        verts=[]
        faces=[]
        for k in range(n):
            a=k*tau/n+pi/8
            for rad in [r*cos(pi/8) if i and k%2 else r,1.76/max(abs(cos(a)),abs(sin(a)))]:
                for y in [-.15,.15]:
                    verts.append((cx+rad*cos(a),y,1.76+rad*sin(a)))
            b,c=k*4,(k+1)%n*4
            faces.extend([(b,b+2,c+2,c),(b+1,c+1,c+3,b+3),(b,c,c+1,b+1),(b+2,b+3,c+3,c+2)])
        finish(shape.make_mesh('Partition'+str(i),verts,faces),'Lime')
        for side in [-1,1]:
            bpy.ops.mesh.primitive_torus_add(major_segments=8 if i else n,minor_segments=24,major_radius=r+.036,
                    minor_radius=.091,location=(cx,.144*side,1.76),rotation=(pi/2,0,0))
            rim=finish(bpy.context.object,'Ridge')
            rim.name='Reveal'
            if i:
                rim.rotation_euler.rotate_axis('Z',pi/8)
        if i:
            for j in range(-3,4):
                span=1.74-max(0,abs(j)-1)*.29
                block('Lattice',(cx+j*.222,0,1.76),(.041,.05,span),'Bronze',.004)
                block('Lattice',(cx,.012,1.76+j*.222),(span,.048,.041),'Bronze',.004)
            block('Skirting',(cx,0,.24),(3.52,.39,.48),'Ridge')
        else:
            block('Threshold',(cx,0,.17),(3.52,.39,.34),'Ridge')
        block('Coping',(cx,0,3.54),(3.52,.69,.128),'Tile')
        for j in range(18):
            u=cx+(j-8.5)*3.52/18
            roll=profile('Tile cap',[(-.404,.021),(-.389,.036),(-.387,.066),(-.38,.079),
                          (-.37,.095),(-.327,.095),(-.32,.084),(.32,.084),(.327,.095),
                          (.37,.095),(.38,.079),(.387,.066),(.389,.036),(.404,.021)],
                          'Ridge',(u,0,3.61),32)
            roll.rotation_euler.x=pi/2

builders={'pavilion':pavilion,'wall':wall,'silk':silk,'bridge':bridge,'lantern':lantern,'koi':koi,'lotus':lotus}
builders[job]()
print('Preflight',shape.preflight())
bpy.context.view_layer.update()
parts=list(scene.objects)
key={'pavilion':'Post','wall':'Partition0','silk':'Shade','bridge':'Arch girder','koi':'Kohaku','lantern':'Pedestal','lotus':'Seed pod'}[job]
checks={'mesh':shape.audit(key),'section':shape.section(key,{'pavilion':[2],'wall':[1.76],'silk':[0],'bridge':[1.45],'koi':[0],'lantern':[.55],'lotus':[.08]}[job])}
if job=='bridge':
    checks['railGap']=shape.gap('Handrail','Midrail')
(out/'measurements.json').write_text(json.dumps(checks,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(out/(job+'.blend')))
bpy.ops.export_scene.gltf(filepath=str(root/'public'/(job+'.glb')),export_apply=True,export_format='GLB')
# Two orthographic review angles, using temporary studio lights.
scene.render.engine='CYCLES'
scene.cycles.samples=10
scene.cycles.use_denoising=False
scene.render.resolution_x=640
scene.render.resolution_y=360 if job=='bridge' else 500
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.52,.56,.62)
bpy.ops.object.light_add(type='SUN',rotation=(.58,-.55,-.46))
bpy.context.object.data.energy=3.2
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale={'pavilion':9.2,'silk':2.2,'wall':12,'bridge':10,'lantern':2.85,'koi':1.12,'lotus':.49}[job]
target=Vector((-.1 if job=='koi' else 0,0,{'pavilion':3.1,'silk':0,'wall':1.8,'bridge':1.43,'lantern':.97,'koi':0,'lotus':.06}[job]))
for name,direction in [('side',(0,-1,.06)),('detail',(.47,-1,1.33 if job in ('koi','lotus') else .56))]:
    cam.location=target+Vector(direction)*10
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)
