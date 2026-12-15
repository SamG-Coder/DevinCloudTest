import * as T from 'three'
import {atmosphere} from './sky.js'

const moods=[
  {sky:0xfff6f0, ground:0xffd2a3, ambient:1.03, sun:0xffe2b5, power:6.5, fog:0xd0e8e2, light:.55, tint:[1,1,1]},
  {sky:0xffc3c5, ground:0xa2869a, ambient:1.18, sun:0xff8738, power:3.9, fog:0xffb28d, light:5, tint:[1.38,.53,.36]},
  {sky:0x799bed, ground:0x483869, ambient:.57, sun:0x93bcff, power:.49, fog:0x304d79, light:9, tint:[.082,.138,.31]}
]
export function lighting(scene,actors,lanterns,silk,renderer){
  scene.fog=new T.FogExp2(0xd0e8e2,.008)
  const sun=new T.DirectionalLight()
  const hemi=new T.HemisphereLight()
  sun.castShadow=true
  sun.shadow.mapSize.set(3072,3072)
  Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:48})
  sun.shadow.normalBias=.026
  sun.shadow.bias=-.00021
  sun.shadow.radius=3.3
  // Broad warm fill from behind the courtyard gives the eaves and bridge
  // a rim of bounced light even when the key light is blocked by foliage.
  const rim=new T.DirectionalLight()
  rim.position.set(2,4,-8)
  scene.add(sun,hemi,rim)
  scene.traverse(item=>{if(item.isLight)item.layers.enable(1)})
  const fill=new T.HemisphereLight()
  const glimmer=new T.DirectionalLight()
  glimmer.position.set(-5,7,-4)
  actors.add(fill,glimmer)
  const setSky=atmosphere(scene,actors,renderer)
  const sprite=document.createElement('canvas')
  sprite.width=sprite.height=128
  const ctx=sprite.getContext('2d')
  const halo=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [radius,alpha] of [[0,1],[.17,.58],[.32,.21],[.7,.032],[1,0]])halo.addColorStop(radius,'rgba(255,255,255,'+alpha+')')
  ctx.fillStyle=halo
  ctx.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(sprite)
  for(const item of silk){
    const paper=item.children.find(child=>child.material.name==='Red silk')
    paper.material=paper.material.clone()
    lanterns.push({paper,item,lit:true})
  }
  for(const lamp of lanterns){
    // The bed receives the bank lights in the garden pass. Carry the
    // transmitted light into the separate pass for fish swimming below it.
    if(lamp.bulb){
      lamp.underwater=lamp.bulb.clone()
      lamp.underwater.color.set(0xffbb74)
      actors.add(lamp.underwater)
    }
    const glow=new T.Sprite(new T.SpriteMaterial({map,color:0xff942f,depthWrite:false,blending:T.AdditiveBlending}))
    glow.position.copy(lamp.bulb?.position ?? lamp.item.position)
    glow.material.depthTest=true
    glow.scale.setScalar(2.24)
    glow.renderOrder=3
    scene.add(glow)
    lamp.glow=glow
  }
  let mood=0
  function lamps() {
    for (const {paper,lit,bulb,underwater,glow,item} of lanterns){
      const power=lit?moods[mood].light:0
      glow.material.opacity=power*.091
      glow.position.copy(bulb?.position ?? item.position)
      glow.position.z+=.34
      if(bulb){
        paper.material.emissive.setRGB(1,.42,.09).multiplyScalar(power*1.7)
        bulb.intensity=power
        underwater.intensity=power*.46
      }else{
        paper.material.emissive.setRGB(.72,.038,.001).multiplyScalar(power*.54)
      }
    }
  }
  function set(index){
    mood=index
    const style=moods[index]
    scene.environmentIntensity=[.55,.44,.33][index]
    actors.environmentIntensity=scene.environmentIntensity*.62
    rim.color.set(style.sun)
    rim.intensity=style.power*.125
    hemi.color.set(style.sky)
    hemi.groundColor.set(style.ground)
    hemi.intensity=style.ambient*[.44,.58,.77][index]
    fill.copy(hemi)
    fill.intensity*=1.89
    glimmer.color.set(style.sun)
    glimmer.intensity=style.power*.42
    sun.color.set(style.sun)
    sun.intensity=style.power
    sun.position.set(-12,index===1?6:10,-9.6)
    scene.fog.color.set(style.fog)
    setSky(sun.position,style.tint,index===2)
    lamps()
  }
  return {set,lamps}
}
