import * as T from 'three'
import {maps,v} from './assets.js'

const moods=[
  {sky:0xe6f1ff, ground:0xffdfc3, ambient:1.19, sun:0xffe6b3, power:4.48, fog:0xd0e8e2, light:.55, tint:[1,1,1]},
  {sky:0xffc3c5, ground:0xa2869a, ambient:1.18, sun:0xff8738, power:3.9, fog:0xffb28d, light:5, tint:[1.38,.53,.36]},
  {sky:0x799bed, ground:0x483869, ambient:.57, sun:0x93bcff, power:.49, fog:0x304d79, light:9, tint:[.082,.138,.31]}
]
export function lighting(scene,actors,lanterns,silk){
  scene.fog=new T.FogExp2(0xd0e8e2,.016)
  const sun=new T.DirectionalLight()
  const hemi=new T.HemisphereLight()
  sun.castShadow=true
  sun.shadow.mapSize.set(3072,3072)
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:1,far:48})
  sun.shadow.normalBias=.026
  sun.shadow.bias=-.00021
  sun.shadow.radius=2
  scene.add(sun,hemi)
  const fill=new T.HemisphereLight()
  actors.add(fill)
  const sky=new T.Mesh(new T.SphereGeometry(75,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{hills:{value:maps.karst},tint:{value:v(1,1,1)},night:{value:0}},
    vertexShader:`varying vec3 dir;
      void main(){
        dir=position-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`uniform sampler2D hills;
      uniform vec3 tint;
      uniform float night;
      varying vec3 dir;
      void main(){
        vec3 ray=normalize(dir);
        vec2 uv=vec2(.61+atan(ray.x,-ray.z)/1.57079633,.322+.93*ray.y);
        vec3 sky=texture2D(hills,uv).rgb;
        vec3 day=mix(sky,vec3(.79,.88,.91),.065);
        float height=smoothstep(.12,.52,ray.y);
        vec3 dusk=mix(vec3(1.35,.69,.38),vec3(.52,.49,.76),height)*day;
        vec3 color=mix(day,dusk,clamp((1.-tint.g)*2.13,0.,1.));
        color=mix(color,sky*sky,night);
        gl_FragColor=vec4(color*tint,1.);
      }`
  }))
  sky.renderOrder=2
  scene.add(sky)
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
    for (const {paper,lit,bulb,glow,item} of lanterns){
      const power=lit?moods[mood].light:0
      glow.material.opacity=power*.091
      glow.position.copy(bulb?.position ?? item.position)
      glow.position.z+=.34
      if(bulb){
        paper.material.emissive.setRGB(1,.42,.09).multiplyScalar(power*1.7)
        bulb.intensity=power
      }else{
        paper.material.emissive.setRGB(.72,.038,.001).multiplyScalar(power*.54)
      }
    }
  }
  function set(index){
    mood=index
    const style=moods[index]
    hemi.color.set(style.sky)
    hemi.groundColor.set(style.ground)
    hemi.intensity=style.ambient
    fill.copy(hemi)
    fill.intensity*=1.77
    sun.color.set(style.sun)
    sun.intensity=style.power
    sun.position.set(-7,index===1?6:12,4)
    scene.fog.color.set(style.fog)
    sky.material.uniforms.tint.value.fromArray(style.tint)
    sky.material.uniforms.night.value=+(index===2)
    lamps()
  }
  set(0)
  return {set,lamps}
}
