import * as T from 'three'
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const haze=`
  uniform vec3 sunDirection;
  uniform vec3 tint;
  uniform float night;
  uniform float seconds;
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p){
    vec2 cell=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
               mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y);
  }
  float detail(vec2 p){
    float total=0.;
    for(int i=0;i<5;i++){
      total+=noise(p)*exp2(-float(i+1));
      p=mat2(1.66,1.23,-1.23,1.66)*p+3.5;
    }
    return total;
  }
  vec3 horizon(){
    return mix(vec3(.86,.84,.73),vec3(.52,.58,.81),night)*tint;
  }
`

// One continuous direction field across all six faces, including the
// reflection camera. Keep the atmosphere at infinity as the viewer moves.
function skybox(uniforms){
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){
        dir=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:haze+`
      varying vec3 dir;
      void main(){
        vec3 ray=normalize(dir);
        float up=max(ray.y,0.);
        float sun=max(0.,dot(ray,sunDirection));
        vec2 wind=vec2(.006,-.002)*seconds;
        vec2 plane=ray.xz/(up+.115);
        vec2 p=plane*vec2(1.05,1.34)-wind;
        // Two altitudes move at different speeds. Sampling towards the sun
        // distinguishes exposed rims from the shaded interior of each bank.
        float high=detail(plane*vec2(1.1,4.8)-wind*1.74);
        float billows=detail(p);
        float curls=detail(5.*p+billows+.25*wind);
        float cloud= .83*billows+.28*curls;
        float density=smoothstep(.475,.67,cloud);
        float occlusion=detail(p+.12*sunDirection.xz);
        float edge=smoothstep(.0,.16,billows-occlusion);
        vec3 zenith=mix(vec3(.072,.29,.65),vec3(.027,.067,.22),night);
        vec3 air=mix(horizon(),zenith*tint,1.-exp(-up*3.6));
        air=mix(air,vec3(.93,.94,1.)*tint,.34*smoothstep(.48,.7,high)*smoothstep(.05,.44,up));
        vec3 shade=mix(vec3(.37,.47,.62),vec3(.045,.084,.21),night);
        vec3 lit=mix(vec3(1.19,1.09,.96),vec3(.35,.41,.6),night);
        float light=clamp(.41+.54*edge+.5*(1.-density)+.2*up-.34*occlusion,0.,1.);
        vec3 vapor=mix(shade,lit,light)*tint;
        vapor+=tint*(1.-density)*pow(sun,5.)*1.85;
        vec3 color=mix(air,vapor,density*smoothstep(.01,.21,up));
        color+=tint*(.39*pow(sun,8.)+1.9*pow(sun,120.)+12.*pow(sun,2400.));
        vec3 ground=vec3(.066,.084,.044)*tint*(.48+noise(ray.xz*9.));
        gl_FragColor=vec4(mix(ground,color,smoothstep(-.12,.02,ray.y)),1.);
      }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=2
  return sky
}

const relief=new ImprovedNoise()

// A broad apron, steep flanks and a rounded, leaning crown. Sampling erosion
// in world coordinates keeps the two sides of the longitude seam together.
function limestone(angle,distance,height,width,seed){
  const geo=new T.SphereGeometry(1,96,58,0,2*Math.PI,0,Math.PI/2)
  const points=geo.attributes.position
  const cx=distance*Math.sin(angle),cz=-distance*Math.cos(angle)
  for(let i=0;i<points.count;i++){
    const t=points.getY(i)
    const radius=width*(.55+.54*(1-t)**3+.12*Math.sin(seed)*t)
    const x=cx+points.getX(i)*radius+width*.19*t*Math.sin(2.7*seed)
    const z=cz+points.getZ(i)*radius+width*.23*t*Math.cos(seed)
    const y=(height+2)*t-2
    const sample=(scale,vertical)=>relief.noise(x*scale,y*vertical,z*scale)
    const fold=.32*sample(.19,.073)+.12*sample(.51,.14)+.052*sample(1.43,.52)
    const canopy=.19*sample(3.8,3.8)
    const crown=height*(.092*sample(.21,.16)+.026*sample(.88,.73))
    points.setXYZ(i,x+(x-cx)*fold,y+crown*t+canopy,z+(z-cz)*fold)
  }
  geo.computeVertexNormals()
  geo.deleteAttribute('uv')
  return geo
}

function mountainRange(uniforms){
  // Give each arc its own bounds so the camera can cull the far side.
  const arcs=Array.from({length:8},()=>[])
  // Stagger the distances so that nearer shoulders cross more distant peaks.
  for(let layer=0;layer<2;layer++){
    const count=layer?26:18
    for(let i=0;i<count;i++){
      const seed=i+layer*41
      const peaks=arcs[Math.floor(i*arcs.length/count)]
      const angle=(i+.31*Math.sin(8.73*seed)+.42*layer)*2*Math.PI/count
      const distance=(layer?73:48)+5*Math.sin(71.1*seed)
      const height=(layer?15.6:9.2)+(layer?6.4:4.8)*Math.sin(2.42*seed+.5)
      const width=height*(.77+.17*Math.cos(seed*17))
      peaks.push(limestone(angle,distance,height,width,seed))
      if(i%3!==1){
        peaks.push(limestone(angle+.129,distance-3,height*.72,width*.82,seed+33))
      }
    }
  }
  // Receding shoulders frame the nearer outcrop above the moon gate.
  arcs[0].push(limestone(.14,83,21.6,17,93),limestone(.25,81,15.5,14,94))
  arcs[7].push(limestone(-.135,85,18.8,16,95))
  const material=new T.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec3 point,slope;
      void main(){
        point=position;
        slope=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:haze+`
      varying vec3 point,slope;
      void main(){
        vec3 n=normalize(slope);
        vec3 ray=point-cameraPosition;
        vec2 p=point.xz+vec2(.61,.38)*point.y;
        float shrubs=detail(p*2.1);
        float gullies=detail(point.xz*.94+point.y*.057);
        float streaks=detail(point.xz*3.9+vec2(.23,.05)*point.y);
        float cliff=smoothstep(.41,.66,gullies*.72+streaks*.38-n.y*.43);
        vec3 trees=mix(vec3(.008,.037,.026),vec3(.085,.182,.074),shrubs);
        vec3 limestone=vec3(.39,.37,.32)*(.42+.85*streaks);
        vec3 albedo=mix(trees,limestone,cliff*.84);
        float sun=max(dot(n,sunDirection),0.);
        vec3 lit=albedo*(.51+sun*1.45)*(.5+shrubs)*tint;
        float mist=exp(-max(point.y-1.,0.)*.28)*(.54+.75*detail(p*.14));
        float fog=1.-exp(-.00012*dot(ray,ray)-mist);
        vec3 blue=mix(vec3(.175,.31,.47)*tint,horizon(),.12+.41*mist);
        gl_FragColor=vec4(mix(lit,blue,fog),1.);
      }`
  })
  const range=new T.Group()
  for(const peaks of arcs)range.add(new T.Mesh(mergeGeometries(peaks),material))
  return range
}

export function atmosphere(scene,actors,renderer){
  const uniforms={
    sunDirection:{value:new T.Vector3()},tint:{value:new T.Vector3()},night:{value:0},seconds:{value:0}
  }
  const sky=skybox(uniforms)
  scene.add(sky)
  scene.add(mountainRange(uniforms))
  // Capture the shader's own radiance for rough and polished surfaces.
  const probe=new T.Scene()
  probe.add(sky.clone())
  sky.layers.set(1)
  sky.onBeforeRender=()=>{uniforms.seconds.value=performance.now()*.001}
  const filter=new T.PMREMGenerator(renderer)
  let lighting
  return (direction,tint,night)=>{
    uniforms.sunDirection.value.copy(direction).normalize()
    uniforms.tint.value.fromArray(tint)
    uniforms.night.value=Number(night)
    lighting?.dispose()
    lighting=filter.fromScene(probe)
    scene.environment=actors.environment=lighting.texture
  }
}
