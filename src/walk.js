import {MathUtils,Vector2} from 'three'

// Stone boundaries include the edging. Walking leaves a little room for shoulders.
export const walks=[
  [-9.78,-8.22,-9.98,11.36],
  [8.22,9.78,-9.98,11.36],
  [-8.22,8.22,9.8,11.36],
  [-8.22,.71,-9.98,-8.42],
  [2.89,8.22,-9.98,-8.42]
]
const paving=[
  ...walks,
  [.71,2.89,-16.45,-8.18],
  [-14.44,-4.48,-.93,.93],
  [4.48,14.44,-.93,.93]
]

export function distanceToPaving(x,z){
  let distance=Infinity
  for(const [left,right,back,front] of paving){
    const dx=Math.max(0,left-x,x-right)
    const dz=Math.max(0,back-z,z-front)
    distance=Math.min(distance,dx*dx+dz*dz)
  }
  return Math.sqrt(distance)
}

export const paths=[
  [-9.6,9.6,-.76,.76],
  [-9.6,-8.42,-9.64,11.18],
  [8.42,9.6,-9.64,11.18],
  [-9.6,9.6,9.96,11.18],
  [-9.6,9.6,-9.64,-8.57],
  [1.2,2.4,-15.73,-8.53],
  [-3.98,-2.66,-9.34,-6.34],
  [-4.65,-1.99,-7.82,-4.95]
]
export function onPath(x,z,pad=0){
  return paths.some(([left,right,back,front])=>
    x>=left-pad && x<=right+pad && z>=back-pad && z<=front+pad)
}

export function walkHeight(x,z){
  if(Math.abs(z)<.9 && Math.abs(x)<4.56){
    return .56+1.18*(1-(x/4.5)**2)
  }
  if(z< -8.25 && x>=.7 && x<=2.9){
    return .65+.107*Math.max(0,3-Math.abs(z+10.7)/.462)
  }
  if(x>=-4.65 && x<=-1.99 && z< -4.9 && z> -8.63){
    return .62+.19*MathUtils.smoothstep(z,-8.63,-8.24)
  }
  if(Math.abs(z)<.93 && Math.abs(x)<8.22)return .54
  return .64
}

// Spawn on dry ground for the elevated views over the water.
const entrances=[
  [0,10.55,0,-.08],[-1.35,10.1,-.21,-.36],[1.65,0,Math.PI/2,-.15],
  [-3.32,-6.34,Math.PI,-.14],[1.8,-9,0,-.04]
]

export function walker(){
  const held=new Set()
  const stick=new Vector2()
  const direction=new Vector2()
  const velocity=new Vector2()
  let x,z,yaw,pitch,targetYaw,targetPitch,height
  function ease(value,target,rate,dt){
    return Math.abs(target-value)<.00001?target:MathUtils.damp(value,target,rate,dt)
  }
  const clear=()=>{
    held.clear()
    stick.set(0,0)
    velocity.set(0,0)
    targetYaw=yaw
    targetPitch=pitch
  }
  window.addEventListener('blur',clear)
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()))
  return {
    stick, clear,
    enter(view){
      ;[x,z,yaw,pitch]=entrances[view]
      height=walkHeight(x,z)
      clear()
    },
    key(key){
      if(!['a','d','w','s','arrowleft','arrowright','arrowup','arrowdown'].includes(key))return false
      held.add(key)
      return true
    },
    look(dx,dy){
      targetYaw-=dx*.003
      targetPitch=MathUtils.clamp(targetPitch-dy*.003,-1.33,1.3)
    },
    move(dt){
      const left=Number(held.has('arrowleft'))-Number(held.has('arrowright'))
      const oldYaw=yaw,oldPitch=pitch,oldHeight=height
      targetYaw+=left*dt*1.65
      yaw=ease(yaw,targetYaw,18,dt)
      pitch=ease(pitch,targetPitch,18,dt)
      const right=Number(held.has('d'))-Number(held.has('a'))
      const forward=Number(held.has('w')||held.has('arrowup'))-Number(held.has('s')||held.has('arrowdown'))
      direction.set(right,-forward).add(stick).clampLength(0,1)
      // Integrate the damped velocity over this frame, including the coast
      // after releasing a key. This keeps travel independent of frame rate.
      const rate=direction.lengthSq()>0?10:14
      const gain=1-Math.exp(-rate*dt)
      const side=direction.x*dt+(velocity.x-direction.x)*gain/rate
      const ahead=direction.y*dt+(velocity.y-direction.y)*gain/rate
      velocity.lerp(direction,gain)
      if(velocity.distanceToSquared(direction)<1e-9)velocity.copy(direction)
      const dx=(side*Math.cos(yaw)+ahead*Math.sin(yaw))*2.1
      const dz=(ahead*Math.cos(yaw)-side*Math.sin(yaw))*2.1
      const oldX=x,oldZ=z
      if(onPath(x+dx,z))x+=dx
      if(onPath(x,z+dz))z+=dz
      height=ease(height,walkHeight(x,z),13,dt)
      return oldYaw!==yaw || oldPitch!==pitch || oldHeight!==height || oldX!==x || oldZ!==z
    },
    pose(camera,zoom){
      camera.position.set(x,height+1.57,z)
      camera.rotation.set(pitch,yaw,0,'YXZ')
      camera.aspect=innerWidth/innerHeight
      camera.fov=MathUtils.clamp((camera.aspect<1?78:65)/zoom,28,90)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
  }
}
