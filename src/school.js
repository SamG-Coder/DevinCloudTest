import {MathUtils, Vector3} from 'three'

const {sin,cos,PI,hypot,atan2}=Math
const {clamp,lerp,smoothstep,damp}=MathUtils
const duration=300
const count=10
const gulpTimes=[5,87,213]
const direction=new Vector3()

function pulse(t,start,peak,end) {
  return smoothstep(t,start,peak)*(1-smoothstep(t,peak,end))
}

// Use periodic harmonics so the routes and depth schedules join continuously.
// Offsets stagger the fish, with irregular intervals between visits to the surface.
export function routine(fish,time) {
  const {id,size,goal}=fish
  const t=(time+id*duration/count)%duration
  const a=t*2*PI/duration
  const turn=a*(8+id%4)+.58*sin(7*a+id)+.19*sin(17*a)
  const forage=pulse(t,29,45,62)+pulse(t,137,153,181)+pulse(t,245,260,284)
  const distance=(1.25+.43*sin(5*a+id))*(1-.54*forage)
  const x=distance*cos(turn)+.51*sin(4*a+id)
  const z=3.41+1.82*sin(turn)+.84*cos(3*a+id)
  let surface=0
  let sip=0
  for (const start of gulpTimes) {
    const age=t-start
    surface+=smoothstep(age,-3.7,-.15)*(1-smoothstep(age,.54,3.26))
    sip+=pulse(age,-.16,.16,.54)
  }
  const depth=lerp(.32+.086*sin(11*a+id),.5,forage)
  goal.set(x,-lerp(depth,size*(.137-.036*sip),surface),z)
  fish.sip=sip
  fish.pitch=.34*surface+.12*sip-.28*forage
  fish.surface=surface
}

export function schoolMotion(){
  const fish=Array.from({length:count},(_,id)=>{
    const f={id,size:.69+.17*cos(id*5.2),goal:new Vector3(),position:new Vector3(),
      velocity:new Vector3(),yaw:0,beat:id,pitch:0,bank:0,sip:0}
    routine(f,0)
    f.position.copy(f.goal)
    routine(f,.1)
    f.velocity.subVectors(f.goal,f.position).multiplyScalar(10)
    f.yaw=atan2(-f.velocity.z,f.velocity.x)
    return f
  })
  const food=new Vector3()
  let splash=-30
  const feed=(point,time)=>{
    food.set(clamp(point.x,-1.72,1.72),0,clamp(point.z,.1,5.54))
    splash=time
  }

  function step(time,dt,ripple){
    const age=time-splash
    for(const f of fish){
      const previousSip=f.sip
      routine(f,time)
      const {id,goal,position,velocity}=f
      const reaction=age-.09*(id%5)
      const approach=smoothstep(reaction,.48,1.65)*(1-smoothstep(reaction,8,13))
      const angle=id*2.4+age*.35
      const spread=.32+.067*id
      const dx=position.x-food.x, dz=position.z-food.z
      const distance=hypot(dx,dz)
      const startle=pulse(reaction,0,.14,1)*(1-smoothstep(distance,.35,1.8))
      const nibble=approach*(1-smoothstep(distance,.42,1.08))*pulse((age+id)%2.85,.32,.62,1.07)
      goal.x=lerp(goal.x,food.x+spread*cos(angle),approach)
      goal.z=lerp(goal.z,food.z+spread*sin(angle),approach)
      goal.y=lerp(goal.y,-f.size*(.24-.14*nibble),approach)
      f.sip=lerp(f.sip,nibble,approach)
      f.pitch=lerp(f.pitch,.1+.35*nibble,approach)-.22*startle
      if(previousSip<.5 && f.sip>=.5){
        ripple(position.x+.34*f.size*cos(f.yaw),position.z-.34*f.size*sin(f.yaw),time)
      }

      // A nearby splash triggers a short dive before curious fish return.
      direction.subVectors(goal,position).multiplyScalar(2.5)
      direction.y=0
      direction.clampLength(0,.59+.55*approach)
      direction.x+=startle*dx*3/(distance+.05)
      direction.z+=startle*dz*3/(distance+.05)
      for(const other of fish){
        if(other===f) continue
        const x=position.x-other.position.x,z=position.z-other.position.z
        const d=hypot(x,z)
        if(d>1.35)continue
        const repel=3.4*(1-smoothstep(d,.28,.71))/(d+.001)
        const follow=.09*(1-approach)*(1-smoothstep(d,.65,1.35))
        direction.x+=x*repel+other.velocity.x*follow
        direction.z+=z*repel+other.velocity.z*follow
      }
      direction.clampLength(0,.72+.66*approach+.83*startle)
      velocity.lerp(direction,1-Math.exp(-dt*(5+startle*10)))
      const speed=velocity.length()
      const error=atan2(-velocity.z,velocity.x)-f.yaw
      const turn=clamp(atan2(sin(error),cos(error)),-1,1)*smoothstep(speed,.01,.15)
      f.yaw+=turn*dt*4
      f.bank=damp(f.bank,-.3*turn,5,dt)
      f.beat+=dt*(3.2+8*speed+1.8*sin(time*2+id))
      position.y=damp(position.y,lerp(goal.y,-.49,startle),7+12*f.sip,dt)
    }
    for(const f of fish) f.position.addScaledVector(f.velocity,dt)
  }
  // Settle close neighbours across the end of the previous lap before display.
  for(let frame=0;frame<120;frame++) step(duration-4+frame/30,1/30,()=>{})
  return {fish,feed,step}
}
