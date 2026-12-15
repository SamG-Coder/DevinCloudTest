import * as T from 'three'
import {load,breeze} from './assets.js'
import {landscape,margin,landingHeight} from './landscape.js'
import {lighting} from './light.js'
import {pond} from './pond.js'
import {fallingLeaves} from './litter.js'
import {GardenRenderer} from './render.js'
import {pose,views} from './views.js'
import {walker} from './walk.js'
import {navigation} from './navigation.js'

const canvas=document.querySelector('canvas')
const display=new GardenRenderer(canvas)
const scene=new T.Scene()
const actors=new T.Scene()
const camera=new T.PerspectiveCamera(46,innerWidth/innerHeight,.055,110)
camera.rotation.order='YXZ'
const params=new URLSearchParams(location.search)
let view=Math.max(0,views.findIndex(([name])=>name===params.get('view')))
let mood=Math.max(0,['day','dusk','night'].indexOf(params.get('time')))
await load()
const garden=landscape(scene)
const light=lighting(scene,actors,garden.lanterns,garden.lamps,display.renderer)
const pool=pond(actors,display.reflection,display.sample.depthTexture,garden.lanterns)
const leaves=fallingLeaves(actors,garden.trees,landingHeight)
let elapsed=0
let last=performance.now()
let azimuth=0,elevation=0,zoom=1
let drag=null
let walking=false
const walk=walker()
const trail=[]
const controls=navigation({back,visit:changeView,toggleWalk,cycleLight:()=>changeLight(mood+1),stick:walk.stick})

function sync(){
  canvas.classList.toggle('walking',walking)
  if(!walking && document.pointerLockElement===canvas)document.exitPointerLock()
  controls.update(view,mood,walking,walking || trail.length>0)
}

function toggleWalk(){
  walking=!walking
  if(walking){
    walk.enter(view)
    if(matchMedia('(pointer:fine)').matches && canvas.requestPointerLock){
      // Drag-to-look remains available if the browser declines capture.
      canvas.requestPointerLock()?.catch(()=>{})
    }
  }else walk.clear()
  drag=null
  sync()
  updateCamera()
}

let locked=false
document.addEventListener('pointerlockchange',()=>{
  const wasLocked=locked
  locked=document.pointerLockElement===canvas
  if(locked && !walking)document.exitPointerLock()
  if(wasLocked && !locked && walking)toggleWalk()
})
document.addEventListener('mousemove',event=>{
  if(locked && walking)walk.look(event.movementX,event.movementY)
})

function back(){
  if(walking)return toggleWalk()
  if(!trail.length)return
  const saved=trail.pop()
  view=saved.view
  azimuth=saved.azimuth
  elevation=saved.elevation
  zoom=saved.zoom
  sync()
  updateCamera()
}

function updateCamera(){
  if(walking)walk.pose(camera,1)
  else pose(camera,view,azimuth,elevation,zoom)
  display.reset(false)
}
function changeView(index){
  const next=T.MathUtils.euclideanModulo(index,views.length)
  if(view!==next || azimuth || elevation || zoom!==1)trail.push({view,azimuth,elevation,zoom})
  if(trail.length>64)trail.shift()
  walking=false
  walk.clear()
  drag=null
  view=next
  azimuth=elevation=0
  zoom=1
  sync()
  updateCamera()
}
function changeLight(index){
  mood=index%3
  light.set(mood)
  sync()
  display.reset()
}
function tap(event){
  const ray=new T.Raycaster()
  ray.layers.enable(1) // Include the animated crowns when shaking a cherry.
  ray.setFromCamera({x:event.clientX/innerWidth*2-1,y:1-event.clientY/innerHeight*2},camera)
  // Only intersect pickable objects once on release, never on pointer move.
  const objects=[pool.surface, ...garden.lanterns.map(l=>l.item), ...garden.trees,
    garden.pavilion,garden.bridge,garden.gate]
  for(const {object,point} of ray.intersectObjects(objects)){
    if(object===pool.surface){
      if(margin(point.x,point.z)<-.12){
        pool.feed(point,elapsed)
        return
      }
      continue
    }
    let root=object
    while(root.parent && root.parent!==scene)root=root.parent
    const lamp=garden.lanterns.find(l=>l.item===root)
    if(lamp){
      lamp.lit=!lamp.lit
      light.lamps()
      display.reset(false)
    }else if(root.userData.kind==='cherry'){
      leaves.shake(root,elapsed)
    }else if(walking)return
    else if(root===garden.bridge)changeView(2)
    else if(root===garden.pavilion)changeView(3)
    else if(root===garden.gate)changeView(4)
    return
  }
  if(!walking)changeView(view+1)
}
canvas.addEventListener('pointerdown',e=>{
  if(controls.close() || drag || (!walking && !e.isPrimary))return
  if(locked){
    tap({clientX:innerWidth/2,clientY:innerHeight/2})
    return
  }
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,azimuth,elevation,moved:false}
})
canvas.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved && Math.hypot(dx,dy)<5)return
  drag.moved=true
  if(walking){
    walk.look(dx,dy)
    drag.x=e.clientX
    drag.y=e.clientY
    return
  }
  const arc=[.39,.82,.29,.36,.34][view]
  azimuth=T.MathUtils.clamp(drag.azimuth-dx*2/innerWidth,-arc,arc)
  elevation=T.MathUtils.clamp(drag.elevation-dy/innerHeight,-.26,.12)
  updateCamera()
})
canvas.addEventListener('pointerup',e=>{
  if(drag?.id!==e.pointerId)return
  if(!drag.moved)tap(e)
  drag=null
})
canvas.addEventListener('pointercancel',()=>{drag=null})
canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  if(walking)return
  zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),.78,2.15)
  updateCamera()
},{passive:false})
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return
  if(e.key==='Escape'){
    if(!controls.close()){
      if(walking)toggleWalk()
      else changeView(0)
    }
    return
  }
  if(walking && walk.key(e.key.toLowerCase())){
    e.preventDefault()
    return
  }
  if(/^[1-5]$/.test(e.key))changeView(Number(e.key)-1)
  if(e.key==='ArrowRight')changeView(view+1)
  if(e.key==='ArrowLeft')changeView(view-1)
  if(e.key.toLowerCase()==='t')changeLight(mood+1)
})
window.addEventListener('resize',()=>{
  display.resize()
  updateCamera()
})
canvas.addEventListener('webglcontextrestored',()=>changeLight(mood))
document.addEventListener('visibilitychange',()=>{last=performance.now()})
changeLight(mood)
updateCamera()
let ready=false
function draw(now){
  const dt=Math.max(0,(now-last)*.001)
  last=now
  elapsed+=dt
  breeze(elapsed)
  if(walking && walk.move(Math.min(dt,.12)))updateCamera()
  pool.update(elapsed,dt,mood)
  leaves.update(elapsed)
  display.draw(scene,actors,camera)
  canvas.dataset.frame=display.frame
  if(!ready){
    controls.show()
    ready=true
  }
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
