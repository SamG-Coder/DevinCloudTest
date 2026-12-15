import {rockShape, rockMaterial} from './rockery.js'
import * as T from 'three'
import { maps, model, plant, rand, tau, v } from './assets.js'

const {sin,cos,abs,max,min,hypot} = Math
const bank = (z,side) => 4.28+.82*sin(z*1.02+side*.45)-.031*z*z+.2*sin(2*z)
export const margin = (x,z) => max(abs(x)-bank(z,Math.sign(x)), abs(z)-8.7+.52*sin(x))
function ground(x,z) {
  const d=margin(x,z)
  const hills=.29*sin(x*1.3+z)*cos(z*.76)+.15*sin(z*3.2-x)+.58
  const path=T.MathUtils.smoothstep(abs(z),1.2,3)
  return -.71+1.15*T.MathUtils.smoothstep(d,-.77,.37)
    + path*(hills*T.MathUtils.smoothstep(d,0,3)+.058*sin(5*x+z)*sin(3*z-x))
}

function addTerrain(scene) {
  const geo=new T.PlaneGeometry(44,44,260,260).rotateX(-Math.PI/2)
  const {position,uv}=geo.attributes
  const colors=[]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i), z=position.getZ(i), y=ground(x,z)
    position.setY(i,y)
    uv.setXY(i,x*.22,z*.22)
    const value=.86+.23*sin(x*1.8+z)*sin(z)
    colors.push(value, value*1.15, value*.88)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const material=new T.MeshLambertMaterial({map:maps.moss, vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.bed={value:maps.bed}
    shader.vertexShader='varying float height;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nheight=position.y;')
    shader.fragmentShader='uniform sampler2D bed; varying float height;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      vec3 riverbed=texture2D(bed,vMapUv*1.5).rgb*vec3(.17,.42,.29)+vec3(.003,.022,.017);
      diffuseColor.rgb=mix(riverbed,diffuseColor.rgb,smoothstep(-.12,.26,height));`)
  }
  const land=new T.Mesh(geo,material)
  land.receiveShadow=true
  scene.add(land)
}

// One draw call per bank material, with independent transforms and tints.
function batch(parent,geo,material,items,shadows=true){
  const mesh=new T.InstancedMesh(geo,material,items.length)
  const transform=new T.Object3D()
  items.forEach(([x,y,z,w,h,d,yaw,color,lean=0,pitch=0],i)=>{
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.rotation.set(pitch,yaw,lean,'YXZ')
    transform.updateMatrix()
    mesh.setMatrixAt(i,transform.matrix)
    mesh.setColorAt(i,new T.Color(color))
  })
  mesh.receiveShadow=true
  mesh.castShadow=shadows
  parent.add(mesh)
  return mesh
}
const lanternSites=[[3.47,4.63,1.12],[-4.65,2.1,.91],[-4.28,-3.4,.93],[4.1,-4,1],[-2.9,6.5,.82]]
function shelfHeight(x,z){
  return Math.max(.54,ground(x,z)+.14)
}
function stones(scene) {
  const rocks=[]
  for(const side of [-1,1]){
    for(let z=-8.6;z<9;){
      const size=.28+rand()**2*.72
      const x=side*(bank(z,side)+rand()*.25-.18)
      const h=abs(z)<1.6?.42:size*(.6+rand()*.59)
      rocks.push([x,.055,z,size*.85,h,size*.78,rand()*tau,rand()>.5?0xc6c1bf:0x959d9b,.28*rand()])
      for(let i=0;i<4;i++) {
        const s=.06+.24*rand()
        rocks.push([x-side*(size*.5+rand()*.43),-.045,z+rand()-.5,s,s*.75,s*.98,rand()*tau,0xd3cec8])
      }
      z+=size*1.13
    }
    for(let i=0;i<14;i++){
      const x=side*(4.65+i*.64),z=.26*sin(i*.65)
      rocks.push([x,.46,z,.86,.068,.34,1.55+.15*rand(),0xffebd6])
    }
    for(let i=0;i<15;i++){
      rocks.push([rand()*7-3.5,.04,side*(8.2+rand()),.64,rand()*.64+.34,.55,rand()*tau,0xa4ac9d])
    }
  }
  const material=rockMaterial()
  const groups=Array.from({length:9},()=>[])
  rocks.forEach((rock,i)=>{
    const [x,y,z,w,h]=rock
    for(const [lx,lz] of lanternSites){
      if(hypot(x-lx,z-lz)<w+.48) rock[4]=min(h,(shelfHeight(lx,lz)-y)*.71)
    }
    groups[i%groups.length].push(rock)
  })
  groups.forEach((items,i)=>batch(scene,rockShape(2.41*i),material,items))
  const shelves=lanternSites.map(([x,z,size])=>{
    const height=shelfHeight(x,z)
    return [x,height*.45,z,.79*size,height*.55,.7*size,x*.14,0xe6ded2]
  })
  batch(scene,rockShape(2,true),material,shelves)
}

function sedges(scene){
  const grass=[]
  for (const side of [-1,1]) {
    for(let i=0;i<27;i++){
      const z=1.74+.214*i+.17*sin(i*17)
      const x=side*(bank(z,side)+.32+.19*sin(i))
      const y=ground(x,z)
      if(lanternSites.some(([lx,lz])=>hypot(x-lx,z-lz)<.7))continue
      for(let k=0;k<26;k++){
        const yaw=k*2.4
        const h=.28+.38*(.5+.5*cos(k*7+i))
        const arc=.13+.44*(.5+.5*sin(k*3+i))
        const color=new T.Color().setHSL(.232+.022*sin(i*3),.52,.245+.064*sin(k*13))
        grass.push([x+.09*sin(yaw),y-.08,z+.09*cos(yaw),.017+.005*sin(k),h,arc,yaw,color])
      }
    }
  }
  const blade=new T.PlaneGeometry(2,1,2,19)
  const {position}=blade.attributes
  const tones=[]
  for(let i=0;i<position.count;i++){
    const t=position.getY(i)+.5, u=position.getX(i)
    position.setXYZ(i,u*(1-.91*t*t),2.27*t-1.89*t*t,t*t+.017*u*u*(1-t*t))
    const light=.19+.86*Math.sqrt(t)
    tones.push(light,light,.7*light)
  }
  blade.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  blade.computeVertexNormals()
  batch(scene,blade,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),grass,false)
}

function gardenPlants(scene){
  const shoots=[],leaves=[], azaleas=[], flowers=[], centers=[], grass=[], stems=[]
  const green=[0x25642e,0x428929,0x75a828,0x376b24,0x689439]
  const choose=list=>list[Math.floor(rand()*list.length)]
  function bush(x,z,r,color){
    const y=ground(x,z)
    if (z>3 && hypot(abs(x)-4,z-4.65)<1.6) return
    if(hypot(x+3.32,z+6.34)<2.6 || hypot(x-1.8,z+10.5)<2.1) return
    const stretch=1+.26*sin(x*5)
    for(let j=0;j<86;j++){
      const a=j*2.4,t=(j+.1)/86,d=Math.sqrt(1-t*t)*r*(.91+.13*sin(3*a+x)+.13*cos(j*14))
      const px=x+cos(a)*d*.87*stretch,pz=z+sin(a)*d*.87
      const py=y+t*r*(.72+.18*cos(x*4))+.105*r*sin(7*a)
      const value=(.32+.56*t)*(.81+.39*rand())
      const shade=new T.Color(value,value,value)
      const group=color && j%5<2 ? azaleas:leaves
      const size=r*(.46+.12*cos(j*7))*(group===leaves?1:.8)
      group.push([px,py,pz,size,size,size,Math.PI/2-a,shade,.88*sin(a*13),-.45-t*.75])
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<35;i++){
      const z=rand()*17-8.5
      if(z>7||abs(z)<1.42) continue
      const x=side*(bank(z,side)+.55+rand()*4)
      bush(x,z,.41+rand()*.88,choose([null,null,0xff4481,0xfdf7de,0xe11e47]))
    }
    for(let i=0;i<200;i++){
      const z=rand()*16-8
      if(abs(z)<1.16)continue
      const x=side*(bank(z,side)-.28+rand()*2)
      const y=ground(x,z), h=.12+.41*rand()
      for(let j=0;j<10;j++){
        const a=rand()*tau
        grass.push([x+rand()*.23,y-.04,z+rand()*.23,.015+rand()*.027,h*(.7+.45*rand()),1,a,choose(green),rand()*.91])
      }
      if(i%2===0){
        const color=choose([0xe9e0cd,0xa483d4,0x7255bb,0xd89424])
        for(let j=0;j<5;j++){
          const px=x+rand()*.32,py=y+h*(.75+rand()*.59),pz=z+rand()*.28
          const radius=.048+.022*sin(i*7+j)
          for(let k=0;k<6;k++){
            const a=k*tau/6+px
            flowers.push([px,py,pz,radius,radius,radius,-a,color,.16+.22*sin(k+i)])
          }
          centers.push([px,py+.006,pz,.011,.009,.011,0,0xde8b1d])
          stems.push([px,y-.06,pz,.0038,py-y+.06,.0038,0,0x407528])
        }
      }
    }
  }
  for(let i=0;i<10;i++) bush(rand()*5-5,-9+rand(),.42+rand()*.31,0xff5880)
  const petal=new T.PlaneGeometry(1,2,12,8)
  const petalPoints=petal.attributes.position
  const pigment=[]
  for(let i=0;i<petalPoints.count;i++){
    const t=petalPoints.getX(i)+.5, edge=petalPoints.getY(i)
    const width=.51*Math.sqrt(Math.max(0,1-(2*t-1)**2))*(.53+.67*t)
    const curl=.32*t*t+.13*edge*edge*width+.05*sin(6*t)
    petalPoints.setXYZ(i,t,curl,width*edge)
    pigment.push(.42+.72*t,.24+.88*t,.48+.68*t)
  }
  petal.setAttribute('color',new T.Float32BufferAttribute(pigment,3))
  petal.computeVertexNormals()
  batch(scene,petal,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),flowers,false)
  const stalk=new T.CylinderGeometry(.76,1,1,10).translate(0,.5,0)
  batch(scene,stalk,new T.MeshLambertMaterial(),stems,false)
  batch(scene,new T.SphereGeometry(1,14,9),new T.MeshLambertMaterial(),centers,false)
  // The terminal leaves extend beyond the rounded azalea crowns.
  for(const [x,y,z,w,h,d,yaw,shade,roll,pitch] of leaves.concat(azaleas)){
    for(let i=0;i<4;i++){
      const point=v(w*(rand()-.5)*.75,h*.41,d*.065).applyEuler(new T.Euler(pitch,yaw,roll,'YXZ'))
      shoots.push([x+point.x,y+point.y,z+point.z,.027,.074,.018,rand()*tau,choose(green),rand()*2-1,-rand()])
    }
  }
  const shoot=new T.PlaneGeometry(2,2,3,6)
  const sprig=shoot.attributes.position
  for(let i=0;i<sprig.count;i++){
    const x=sprig.getX(i),y=sprig.getY(i)
    sprig.setXYZ(i,x*(1-y*y*.99),y,x*x*.58+y*y*.5)
  }
  shoot.computeVertexNormals()
  batch(scene,shoot,new T.MeshLambertMaterial({side:T.DoubleSide}),shoots,false)
  const tuft=new T.PlaneGeometry(1,1,8,10)
  const points=tuft.attributes.position
  for (let i=0;i<points.count;i++) points.setZ(i,.19-.53*(points.getX(i)**2+points.getY(i)**2))
  tuft.computeVertexNormals()
  for (const [items,map] of [[leaves,maps.spray],[azaleas,maps.bloom]]) {
    const foliage=new T.MeshLambertMaterial({map,alphaTest:.36,side:T.DoubleSide})
    batch(scene,tuft,foliage,items)
  }
  const blade=new T.PlaneGeometry(2,1,2,10)
  const bladePoints=blade.attributes.position
  const shades=[]
  for(let i=0;i<bladePoints.count;i++){
    const t=bladePoints.getY(i)+.5, u=bladePoints.getX(i)
    bladePoints.setXYZ(i,u*(1-.98*t*t),t,.118*t**2+.005*u*u*(1-t))
    shades.push(.17+t*1.24,.32+t*1.1,.16+t*.87)
  }
  blade.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  blade.computeVertexNormals()
  batch(scene,blade,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),grass,false)
}

function waterLilies(scene){
  const pads=[]
  for(const [x,z] of [[-2,4.6],[3.4,4.4],[-3,2.1],[1.4,6.75],[-1,-3.7],[2.4,-2.3],[-.9,6.2]]){
    for(let i=0;i<14;i++){
      const a=i*2.4,d=Math.sqrt(i)*.267
      const px=x+cos(a)*d,pz=z+sin(a)*d
      if(margin(px,pz)>-.45) continue
      const r=.15+.173*rand()
      pads.push([px,.018+.012*rand(),pz,r,1,r*.91,rand()*tau,rand()>.5?0xffefbc:0xbbeaae])
      if(i===0 || i===7)model('lotus',scene,px,.043,pz,.72+.58*rand(),a)
    }
  }
  const pad=new T.RingGeometry(.007,1,96,12,.22,tau-.36).rotateX(-Math.PI/2)
  const {position}=pad.attributes
  const colors=[]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),a=Math.atan2(x,z)
    const d=hypot(x,z)
    const rim=1+.027*d*d*sin(7*a)
    position.setXYZ(i,x*rim,.016*d*d+.011*sin(a*9)*d**3,z*rim)
    colors.push(1.07+.7*d,1+.37*d,1.1+.43*d)
  }
  pad.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  pad.computeVertexNormals()
  batch(scene,pad,new T.MeshStandardMaterial({map:maps.lily,side:T.DoubleSide,vertexColors:true,roughness:.53}),pads)
}

function architecture(scene,trees) {
  const pavilion=model('pavilion',scene,-3.32,.22,-6.34,1.11)
  const lamps=[]
  for(let i=0;i<6;i++){
    const a=i*tau/6
    const lamp=model('silk',scene,pavilion.position.x+2.97*cos(a),4.51,pavilion.position.z+2.97*sin(a),.93)
    lamps.push(lamp)
  }
  const gate=model('wall',scene,1.8,.6,-10.5,1.1)
  for(const [x,z,yaw] of [[-8.72,-7.77,.5],[9.6,-5.8,-1.1],[-10.6,2.65,Math.PI/2],[10.7,4.79,-Math.PI/2]]){
    model('wall',scene,x,.44,z,1.1,yaw)
  }
  for(const side of [-1,1]){
    // Find the actual branch above each lantern in the generated tree.
    const tree=trees[side<0?0:2]
    tree.updateMatrixWorld()
    const trunk=tree.children[0]
    const pos=trunk.geometry.attributes.position
    const top=v(side*3.89,3.18+.71*.76,2.85)
    const anchor=v(), sample=v()
    let best=Infinity
    for(let i=0;i<pos.count;i++){
      sample.fromBufferAttribute(pos,i).applyMatrix4(trunk.matrixWorld)
      const distance=sample.distanceToSquared(top)
      if(sample.y>top.y+.38 && distance<best) {
        best=distance
        anchor.copy(sample)
      }
    }
    if(!Number.isFinite(best)) continue
    lamps.push(model('silk',scene,anchor.x,3.18,anchor.z,.76))
    const h=anchor.y-top.y
    const cord=new T.Mesh(new T.CylinderGeometry(.012,.012,h+.06,16),new T.MeshStandardMaterial({color:0x6b2d12}))
    cord.position.set(anchor.x,anchor.y-h/2,anchor.z)
    scene.add(cord)
  }
  return {pavilion,gate,lamps}
}

export function landscape(scene) {
  addTerrain(scene)
  stones(scene)
  gardenPlants(scene)
  sedges(scene)
  waterLilies(scene)
  const bridge=model('bridge',scene,0,0,0)
  const lanterns=[]
  for(const [x,z,size] of lanternSites){
    const y=shelfHeight(x,z)-.012
    const item=model('lantern',scene,x,y,z,size,.16)
    const paper=item.children.find(child=>child.material.name==='Paper')
    paper.material=paper.material.clone()
    const bulb=new T.PointLight(0xff962e,4,4.3,1.7)
    bulb.position.set(x,y+1.31*size,z)
    scene.add(bulb)
    lanterns.push({item,bulb,paper,lit:true})
  }
  const trees=[]
  for(const [type,x,z,h,angle] of [
    ['cherry',-5.53,2.92,6.9,.5],['pine',6,-1.87,7.9,2.15],
    ['maple',6.9,3.2,6,3],['cherry',6,-7.6,6.3,3.1],
    ['lime',-7.2,-6.3,5,1.9],['pine',-7.9,-3,7.1,1.6],
    ['maple',1.3,-14.4,5.5,.9],['cherry',-4.9,7.8,5.2,.5],
    ['lime',8.2,8.7,4.7,2],['willow',-4.4,-14.2,9.65,2.3],
  ]) trees.push(plant(scene,type,x,ground(x,z)-.12,z,h,angle))
  return {lanterns,bridge,trees,...architecture(scene,trees)}
}
