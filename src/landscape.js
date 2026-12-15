import {rockShape, rockMaterial, mineralNoise} from './rockery.js'
import {scatterLitter} from './litter.js'
import {distanceToPaving,onPath,walks,walkHeight} from './walk.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js'
import { maps, model, plant, rand, tau, transmitLeaves, v } from './assets.js'

const {sin,cos,abs,max,min,hypot} = Math
const terrainNoise=new ImprovedNoise()
function foothills(x,z){
  const distance=hypot(x,z)
  const rise=T.MathUtils.smoothstep(distance,19,44)
  if(!rise)return 0
  const ridge=terrainNoise.noise(x*.088,12,z*.088)
  const grove=terrainNoise.noise(x*.41,7,z*.41)
  const canopy=terrainNoise.noise(x*1.92,2,z*1.92)
  return rise*(3.25+1.76*ridge+.36*grove)+Math.sqrt(rise)*.18*canopy
}
const bank = (z,side) => 4.28+.82*sin(z*1.02+side*.45)-.031*z*z+.2*sin(2*z)
export const margin = (x,z) => max(abs(x)-bank(z,Math.sign(x)), abs(z)-8.7+.52*sin(x))
function ground(x,z) {
  const d=margin(x,z)
  const undulation=.11*sin(1.3*x+z)*cos(z*.76)+.055*sin(3.2*z-x)
  const bed=-.71+1.15*T.MathUtils.smoothstep(d,-.77,.37)
  const path=T.MathUtils.smoothstep(abs(z),1.1,2.9)
  const rise=T.MathUtils.smoothstep(d,.07,2.2)*path
  const yard=bed+rise*(.14+undulation)+.022*sin(4*x+z)*sin(3*z-x)*path
  const terrace=T.MathUtils.smoothstep(-z,7.7,8.7)
  const level=T.MathUtils.lerp(yard,.54+.027*cos(2*x+z)*sin(3*z),terrace)
  // Keep the planting bed below the stone steps, including behind the dais.
  const outer=T.MathUtils.smoothstep(max(abs(x),abs(z)),16.2,22)
  const shoulder=distanceToPaving(x,z)
  const hummocks=outer*(1-T.MathUtils.smoothstep(outer,0,1)*.82)*T.MathUtils.smoothstep(shoulder,0,.85)*
    (.68+.28*sin(x*.86+z*.22)+.25*cos(z*.94-x*.34)+undulation)
  const approach=(1-T.MathUtils.smoothstep(abs(z),.98,1.42))*(1-T.MathUtils.smoothstep(abs(x),8.24,8.8))
  const edge=.553-.1*approach+.012*sin(4*x-z)*cos(5*z)
  const grade=T.MathUtils.lerp(min(level,edge),level,T.MathUtils.smoothstep(shoulder,.05,1.05))
  const yardHeight=T.MathUtils.lerp(grade,edge,T.MathUtils.smoothstep(d,.18,1.1)*(1-T.MathUtils.smoothstep(shoulder,0,.4)))
  return Math.min(yardHeight,.29+.6*T.MathUtils.smoothstep(hypot(x+3.32,z+6.34),2.75,3.7))+hummocks+foothills(x,z)
}

export function landingHeight(x,z){
  if(abs(z)<.93 && abs(x)<4.48)return walkHeight(x,z)
  if(distanceToPaving(x,z)===0){
    if(abs(x)>9.78 && abs(z)<.93)return .64+.12*max(0,3-abs(Math.round((abs(x)-10.013)/.466)-2))
    return walkHeight(x,z)+.006
  }
  return max(0,ground(x,z))
}

function addTerrain(scene) {
  // Preserve the central 384 cells, then spread the outer rows progressively
  // into the mountains. All four sides share vertices with the garden floor.
  const geo=new T.PlaneGeometry(66,66,576,576).rotateX(-Math.PI/2)
  const extend=value=>value+Math.sign(value)*.48*max(0,abs(value)-22)**2
  const {position,uv}=geo.attributes
  const colors=[]
  for(let i=0;i<position.count;i++){
    const x=extend(position.getX(i)),z=extend(position.getZ(i)),y=ground(x,z)
    position.setXYZ(i,x,y,z)
    uv.setXY(i,x*.92,z*.92)
    const value=.86+.23*sin(x*1.8+z)*sin(z)
    colors.push(value, value*1.15, value*.88)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const material=new T.MeshStandardMaterial({map:maps.soil, bumpMap:maps.soil,bumpScale:.17,roughness:.89,vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.bed={value:maps.bed}
    shader.vertexShader='varying float height;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nheight=position.y;')
    shader.fragmentShader=mineralNoise+'uniform sampler2D bed; varying float height;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      // Shallow gravel picks up local lantern light. Red light falls off
      // first as the bed slopes down into the deeper part of the pond.
      float depthBelow=max(0.,-height);
      vec3 transmission=exp(-depthBelow*vec3(2.1,.53,.71));
      vec3 gravel=texture2D(bed,vMapUv*.36).rgb;
      vec3 riverbed=(gravel*vec3(.55,.51,.4)+vec3(.016,.03,.024))*transmission;
      float soilNoise=sediment(vMapUv);
      float damp=smoothstep(-.09,.0,height)*(1.-smoothstep(.04,.37,height+.24*soilNoise));
      diffuseColor.rgb*=vec3(1.+soilNoise,1.+.77*soilNoise,1.+.53*soilNoise)*(1.-.42*damp);
      float woodland=smoothstep(15.2,19.,length(vMapUv));
      float crowns=grit(vMapUv*.56)+.9*grit(vMapUv*2.6)+.61*grit(vMapUv*7.9);
      vec3 grove=mix(vec3(.004,.017,.009),vec3(.035,.078,.024),smoothstep(-.39,.56,crowns));
      float haze=smoothstep(23.,56.,length(vMapUv))*.52;
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(grove,vec3(.066,.115,.16),haze),woodland);
      diffuseColor.rgb=mix(riverbed,diffuseColor.rgb,smoothstep(-.12,.26,height));`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.24,damp);')
  }
  const land=new T.Mesh(geo,material)
  land.receiveShadow=true
  scene.add(land)
  return land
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
    for(let i=0;i<15;i++){
      rocks.push([rand()*7-3.5,.04,side*(8.2+rand()),.64,rand()*.64+.34,.55,rand()*tau,0xa4ac9d])
    }
  }
  const material=rockMaterial()
  const groups=Array.from({length:9},()=>[])
  rocks.forEach((rock,i)=>{
    const [x,y,z,w,h]=rock
    if(hypot(x+3.32,z+6.34)<2.8+w || distanceToPaving(x,z)<w+.04)return
    for(const [lx,lz] of lanternSites){
      if(hypot(x-lx,z-lz)<w+.48) rock[4]=min(h,(shelfHeight(lx,lz)-y)*.71)
    }
    groups[i%groups.length].push(rock)
  })
  // Groups of partly buried limestone emerge from the beds by the walls.
  for(const side of [-1,1]){
    for(const [cx,cz,size] of [[5.4,13.4,.94],[9.1,13.8,.69],[10.35,6.65,.46],[10.32,-4.9,.43],[4.3,-12.3,.78]]){
      for(let j=0;j<5;j++){
        const x=side*(cx+size*.88*sin(j*2.2)),z=cz+size*.82*cos(j*2.2)
        const r=size*(.36+.56*rand())
        if(distanceToPaving(x,z)<r+.12 || abs(x)+r>10.78)continue
        groups[j].push([x,ground(x,z)-r*.18,z,r*.83,r*(j===0?1.65:.8),r,rand()*tau,0xc7c6ba,.23])
      }
    }
  }
  // A tall, tilted scholar's stone anchors the far end of the moon-gate walk.
  for(const [i,x,z,w,h,d,lean] of [
    [6,1.37,-18.51,.63,1.42,.73,-.21],[3,2.03,-18.6,.67,.72,.62,.18],
    [5,.76,-18.05,.56,.44,.64,.22],[8,2.66,-17.91,.36,.31,.39,-.09]
  ]){
    groups[i].push([x,ground(x,z)+h*.43,z,w,h,d,i,0xcccaba,lean])
  }
  const surfaces=groups.map((items,i)=>batch(scene,rockShape(2.41*i),material,items))
  const shelves=lanternSites.map(([x,z,size])=>{
    const height=shelfHeight(x,z)
    return [x,height*.45,z,.79*size,height*.55,.7*size,x*.14,0xe6ded2]
  })
  surfaces.push(batch(scene,rockShape(2,true),material,shelves))
  return surfaces
}

function groundCover(scene){
  const leaves=[],stones=[]
  // Individual ribbed rosettes and exposed gravel follow the grade around
  // the outside of the path, leaving the threshold and steps clear.
  for(let i=0;i<7600;i++){
    const x=rand()*26-13, z=rand()*39-20
    const distance=distanceToPaving(x,z)
    if (margin(x,z)<.13 || distance<.14 || hypot(x+3.32,z+6.34)<2.86)continue
    const y=ground(x,z)
    const patch=sin(x*3+z)*cos(z*2.6-x)+.38*sin(x*5+z*4)
    if(patch<-.25){
      const width=min(distance*.86,.047+rand()**3*.19)
      stones.push([x,y,z,width,.72*width,.8*width,rand()*tau,0xb6a89a])
      continue
    }
    const r=min(distance,.11+.19*rand()+.083*patch)
    for(let j=0;j<9;j++){
      const angle=2.4*j+i
      const color=new T.Color().setHSL(.212+.062*rand(),.49,.17+rand()*.16)
      leaves.push([x,y-.023,z,r*(.083+.13*rand()),r*(.42+.71*rand()),
        r*(.7+.57*rand()),angle,color,.56*rand()-.28])
    }
  }
  // Concentrate small river stones beside the slate rather than scattering
  // them uniformly through the bed. Vary the band width along the path.
  for(const [x0,x1,z0,z1] of walks){
    const vertical=x1-x0<z1-z0
    const start=vertical?z0:x0, end=vertical?z1:x1
    for(const sign of [-1,1]){
      for(let t=start;t<end;t+=.032){
        const offset=.026+rand()*(.1+.05*sin(t*3.8+sign)+.025*cos(t*9))
        const x=vertical?(x0+x1)/2+sign*(.78+offset):t
        const z=vertical?t:(z0+z1)/2+sign*(.78+offset)
        if(distanceToPaving(x,z)<.018 || margin(x,z)<.45 || hypot(x+3.32,z+6.34)<2.86)continue
        const r=.021+rand()*.043
        const color=new T.Color().setHSL(.097+.04*rand(),.12,.4+.51*rand())
        stones.push([x,ground(x,z),z,r,r*.63,r*.78,rand()*tau,color])
      }
    }
  }
  const leaf=new T.PlaneGeometry(2,1,4,9)
  const points=leaf.attributes.position
  const pigments=[]
  for(let i=0;i<points.count;i++){
    const u=points.getX(i), t=points.getY(i)+.5
    const width=.036+sin(t*Math.PI)**.8
    points.setXYZ(i,u*width,1.92*t-1.39*t*t+.093*abs(u)*width,t)
    const shade=(.24+.76*t)*(u===0?1.38:1)
    pigments.push(shade,shade,.83*shade)
  }
  leaf.setAttribute('color',new T.Float32BufferAttribute(pigments,3))
  leaf.computeVertexNormals()
  const green=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  green.onBeforeCompile=transmitLeaves
  foliageBatches(scene,leaf,green,leaves,true)
  const pebble=new T.SphereGeometry(1,21,14)
  const pos=pebble.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i)
    const scale=1+.089*sin(4*x+7*y)*cos(4*z-y)
    pos.setXYZ(i,x*scale,Math.min(.83,y*scale+.13*x),z*scale)
  }
  pebble.computeVertexNormals()
  foliageBatches(scene,pebble,new T.MeshStandardMaterial({map:maps.granite,roughness:.76}),stones,true)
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
  const blade=new T.PlaneGeometry(2,1,3,19)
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

// Keep dense leaf geometry local to each view, including the pond reflection.
function foliageBatches(scene,geometry,material,items,shadows){
  const sectors=Array.from({length:12},()=>[])
  for(const item of items){
    const angle=Math.atan2(item[2],item[0])
    const sector=Math.round(angle*sectors.length/tau)
    sectors[(sector+sectors.length)%sectors.length].push(item)
  }
  for(const sector of sectors){
    if(sector.length)batch(scene,geometry,material,sector,shadows)
  }
}

function gardenPlants(scene){
  const shoots=[],leaves=[], azaleas=[], flowers=[], centers=[], grass=[], stems=[]
  const green=[0x25642e,0x428929,0x75a828,0x376b24,0x689439]
  const choose=list=>list[Math.floor(rand()*list.length)]
  function bush(x,z,r,color){
    const y=ground(x,z)
    if(distanceToPaving(x,z)<r*.93)return
    if (z>3 && hypot(abs(x)-4,z-4.65)<1.6) return
    if(hypot(x+3.32,z+6.34)<2.76+r*.85 || hypot(x-1.8,z+10.5)<2.1) return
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
      if(onPath(x,z,.32))continue
      if (hypot(x+3.32,z+6.34)<3.05)continue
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
  for(const side of [-1,1]){
    for(let i=0;i<13;i++){
      const depth=12.36+rand()*5
      const offset=(i%2===0?1:-1)*(1.59+rand()*2.6)
      bush(depth*side,offset,.52+rand()*.81,i%3===0)
      bush(offset+1.8,side<0?-depth:depth+5,.51+rand()*.75,i%4===0)
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<32;i++){
      const x=side*(1.48+rand()*8.64)
      const z=11.67+rand()*3.76
      bush(x,z,.36+rand()*.74,i%6===0)
    }
    for(let i=0;i<22;i++){
      const z=-9.4+i*.94+.21*sin(i)
      const cluster=.5+.5*cos(i*1.42+side)
      bush(side*(10.34+.11*sin(i*3.6)),z,.21+.18*cluster+.14*rand(),i%7===0)
      bush(side*(1.16+i*.42),9.15+.18*sin(i),.22+.18*cluster+.18*rand(),i%8===0)
    }
  }
  for(let i=0;i<21;i++){
    bush(-4+i*.59,-17.24-1.97*rand(),.43+rand()*.67,i%6===0)
  }
  // Irregular thickets screen the transition from the planted gardens to
  // the wooded foothills in the sightlines through all twelve openings.
  for(let i=0;i<92;i++){
    const angle=i*tau/92+.028*sin(i*1.7)
    const radius=22.7+1.62*cos(13*angle)+rand()*2.8
    bush(radius*sin(angle),radius*cos(angle),1.32+rand()*1.8,false)
  }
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
  foliageBatches(scene,shoot,new T.MeshLambertMaterial({side:T.DoubleSide}),shoots,false)
  const tuft=new T.PlaneGeometry(1,1,8,10)
  const points=tuft.attributes.position
  for (let i=0;i<points.count;i++) points.setZ(i,.19-.53*(points.getX(i)**2+points.getY(i)**2))
  tuft.computeVertexNormals()
  for (const [items,map] of [[leaves,maps.spray],[azaleas,maps.bloom]]) {
    const foliage=new T.MeshLambertMaterial({map,alphaTest:.36,side:T.DoubleSide})
    foliage.onBeforeCompile=transmitLeaves
    foliageBatches(scene,tuft,foliage,items,true)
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
  const wax=new T.MeshPhysicalMaterial({
    map:maps.lily,side:T.DoubleSide,vertexColors:true,
    roughness:.51,clearcoat:.34,clearcoatRoughness:.29
  })
  batch(scene,pad,wax,pads)
  const drops=[]
  for(const [x,y,z,r,,depth,yaw] of pads){
    const count=Math.floor(2+rand()**2*10)
    for(let i=0;i<count;i++){
      const angle=.32+rand()*(tau-.6)
      const d=.1+.74*rand()
      const size=.003+rand()**3*.012
      const u=d*cos(angle)*r, w=-d*sin(angle)*depth
      const h=.016*d*d+.011*sin((angle+Math.PI/2)*9)*d**3
      drops.push([x+u*cos(yaw)+w*sin(yaw),y+h+.19*size,z+w*cos(yaw)-u*sin(yaw),
        size,size*.69,size*.91,angle,0xffffff])
    }
  }
  const dew=new T.MeshPhysicalMaterial({
    color:0x42642c,roughness:.068,clearcoat:1,clearcoatRoughness:.04,
    transparent:true,opacity:.71,depthWrite:false,envMapIntensity:2.2
  })
  batch(scene,new T.SphereGeometry(1,16,12),dew,drops,false)
}

// Bevels catch sunlight along individual paving joints. The smaller courses
// step up to the threshold on both sides of the moon gate.
function courtyard(scene) {
  const stone=new T.MeshStandardMaterial({
    map:maps.stone,bumpMap:maps.stone,bumpScale:.23,roughness:.72
  })
  const foundation=new T.Mesh(new T.CylinderGeometry(2.8,2.86,1.08,6),stone)
  foundation.rotation.y=Math.PI/6
  foundation.position.set(-3.32,-.329,-6.34)
  foundation.receiveShadow=true
  scene.add(foundation)
  const pavement=[],bedding=[]
  // Lay three staggered courses between darker, narrow border stones.
  for(const [x0,x1,z0,z1] of walks){
    const vertical=x1-x0<z1-z0
    const start=vertical?z0:x0, end=vertical?z1:x1
    const yaw=vertical?Math.PI/2:0
    bedding.push([(x0+x1)/2,.345,(z0+z1)/2,x1-x0,.55,z1-z0,0,0x393838])
    for(let row=-2;row<=2;row++){
      const rim=abs(row)===2
      const width=rim?.135:.43
      const offset=rim?Math.sign(row)*.7125:row*.43
      const length=rim?1.04:.81
      for(let t=start;t<end;){
        const short=t===start && abs(row)===1
        let step=length*(short?.52:.82+.36*rand())
        if(end-t-step<.36)step=end-t
        const center=t+step/2
        const x=vertical?(x0+x1)/2+offset:center
        const z=vertical?center:(z0+z1)/2+offset
        const shade=new T.Color(rim?0x9ba2a5:0xebe9e3).multiplyScalar(.79+.43*rand())
        pavement.push([x,.381+.004*rand(),z,step-.011,.52,width-.009,yaw,shade])
        t+=step
      }
    }
  }
  for(const side of [-1,1]){
    // The approach continues over the sloping bank into the bridge abutment.
    bedding.push([side*6.35,-.16,0,3.74,1.36,1.76,0,0x585453])
    for(let i=0;i<10;i++){
      const top=.64+.12*max(0,3-abs(i-2))
      pavement.push([side*(10.013+i*.466),top-.26,0,.458,.52,1.86,0,0xf4ede2])
      pavement.push([side*(4.667+i*.374),.28,0,.367,.52,1.82,0,0xe1d9ce])
    }
  }
  for(let row=0;row<19;row++){
    const z=-8.39-row*.462
    const top=.65+Math.max(0,3-Math.abs(5-row))*.107
    for(let col=-1;col<=1;col++){
      const x=1.8+col*.726
      pavement.push([x,top-.26,z,.72,.52,.455,0,new T.Color().setScalar(1.12+.48*rand())])
    }
  }
  batch(scene,new T.BoxGeometry(),new T.MeshLambertMaterial(),bedding,false)
  // Sample at a fixed scale in metres, offsetting the cut on each flagstone.
  const slate=stone.clone()
  slate.bumpScale=.086
  slate.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vec3 local=mat3(instanceMatrix)*position;
      vec2 face=local.xz+vec2(local.y);
      vec2 cut=fract(instanceMatrix[3].xz*vec2(7.21,13.32));
      vMapUv=face*1.16+cut;
      vBumpMapUv=vMapUv;
    `)
  }
  const slab=new RoundedBoxGeometry(1,1,1,3,.019)
  return batch(scene,slab,slate,pavement)
}

// Extrude a single coat of plaster across the whole run. Keep the original
// Blender reveals, tiled roof and latticework in their local coordinates.
function wallFace(left,right){
  const outline=new T.Shape()
  outline.moveTo(left,0)
  outline.lineTo(left,3.52)
  outline.lineTo(right,3.52)
  outline.lineTo(right,0)
  outline.closePath()
  const circle=new T.Path()
  circle.absarc(0,1.76,1.38,0,tau,false)
  outline.holes.push(circle)
  for(const cx of [-3.52,3.52]){
    const hole=new T.Path()
    for(let i=0;i<8;i++){
      const angle=(i+.5)*tau/8
      const x=cx+.85*cos(angle),y=1.76+.85*sin(angle)
      if(i===0)hole.moveTo(x,y)
      else hole.lineTo(x,y)
    }
    hole.closePath()
    outline.holes.push(hole)
  }
  const face=new T.ExtrudeGeometry(outline,{curveSegments:96,depth:.3,bevelEnabled:false})
  face.translate(0,0,-.15)
  const {uv,position}=face.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)*.52,position.getY(i)*.52)
  return face
}

function enclosure(scene){
  const halfGate=3*3.52*1.1/2
  const runs=[
    [-11,-10.5,11,-10.5,1.8],
    [11,-10.5,11,16,0],
    [-11,16,11,16,0],
    [-11,-10.5,-11,16,0]
  ]
  const gates=[], plinths=[], coping=[], courses=[], corners=[]
  const lining=new T.CylinderGeometry(1.33,1.33,.318,192,1,true)
  lining.rotateX(Math.PI/2).translate(0,1.76,0)
  for(const [x0,z0,x1,z1,center] of runs){
    const alongX=z0===z1
    const yaw=alongX?0:-Math.PI/2
    const start=alongX?x0:z0, end=alongX?x1:z1
    const pos=(t,y)=>alongX?[t,y,z0]:[x0,y,t]
    const gate=model('wall',scene,...pos(center,.6),1.1,yaw)
    const face=gate.children.find(child=>child.material.name==='Lime')
    face.geometry=wallFace((start-center)/1.1,(end-center)/1.1)
    const reveal=gate.children.find(child=>child.material.name==='Ridge')
    const sleeve=new T.Mesh(lining,reveal.material.clone())
    sleeve.material.side=T.BackSide
    sleeve.receiveShadow=true
    gate.add(sleeve)
    gates.push(gate)
    // Take the base down below grade in one piece on either side of the sill.
    const sill=1.936
    plinths.push([...pos(center,.29),2*sill+.02,1.368,.458,yaw,0xffffff])
    for(const [a,b] of [[start,center-sill],[center+sill,end]]){
      plinths.push([...pos((a+b)/2,.37),b-a,1.516,.462,yaw,0xffffff])
    }
    for(const [a,b] of [[start,center-halfGate],[center+halfGate,end]]){
      const mid=(a+b)/2
      coping.push([...pos(mid,4.494),b-a+.04,.14,.758,yaw,0xffffff])
      const count=Math.round((b-a)/.215)
      for(let i=0;i<count;i++){
        const t=a+(i+.5)*(b-a)/count
        courses.push([...pos(t,4.571),.102,.88,.102,yaw,0xffffff,0,Math.PI/2])
      }
    }
  }
  const material=name=>gates[0].children.find(child=>child.material.name===name).material
  const block=new RoundedBoxGeometry(1,1,1,3,.009)
  for(const x of [-11,11])for(const z of [-10.5,16]){
    corners.push([x,2.52,z,.58,4.04,.58,0,0xf0eee7])
    plinths.push([x,.54,z,.64,1.21,.64,0,0xffffff])
    coping.push([x,4.62,z,.96,.24,.96,0,0xffffff])
    coping.push([x,4.76,z,.71,.12,.71,0,0xffffff])
  }
  batch(scene,block,material('Lime'),corners)
  batch(scene,block,material('Ridge'),plinths)
  batch(scene,block,material('Tile'),coping)
  batch(scene,new T.CylinderGeometry(1,1,1,32),material('Ridge'),courses)
  return gates[0]
}

function architecture(scene,trees) {
  const pavilion=model('pavilion',scene,-3.32,.22,-6.34,1.11)
  const lamps=[]
  for(let i=0;i<6;i++){
    const a=i*tau/6
    const lamp=model('silk',scene,pavilion.position.x+2.94*cos(a),4.41,pavilion.position.z+2.94*sin(a),.93)
    lamps.push(lamp)
  }
  const gate=enclosure(scene)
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
  const land=addTerrain(scene)
  const rockSurfaces=stones(scene)
  gardenPlants(scene)
  sedges(scene)
  waterLilies(scene)
  const pavement=courtyard(scene)
  groundCover(scene)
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
    ['lime',-6.7,-6.3,5,1.9],['pine',-7.4,-3,7.1,1.6],
    ['maple',-.98,-14.8,5.5,.9],['cherry',-4.9,7.8,5.2,.5],
    ['lime',6.41,7.73,4.7,2],['willow',-4.4,-14.2,9.65,2.3],
  ]) trees.push(plant(scene,type,x,ground(x,z)-.12,z,h,angle))
  for(const [type,x,z,h] of [
    ['maple',-15.6,1.95,5.4],['pine',-18,-1.15,6.5],
    ['lime',15.2,-1.8,5.3],['cherry',17,1.76,6.8],
    ['pine',4.63,-18.36,6.3],['maple',-1.8,19,6.7]
  ])trees.push(plant(scene,type,x,ground(x,z)-.13,z,h,x))
  scatterLitter(scene,[land,...rockSurfaces,pavement],trees)
  return {lanterns,bridge,trees,...architecture(scene,trees)}
}
