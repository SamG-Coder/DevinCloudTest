import * as T from 'three'
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js'

const haze=`
  uniform vec3 sunDirection;
  uniform vec3 tint;
  uniform float night;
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
        vec2 plane=ray.xz/(up+.12);
        float clouds=detail(plane*vec2(1.4,2.3));
        float density=smoothstep(.49,.74,clouds+.09*detail(plane*8.));
        vec3 zenith=mix(vec3(.072,.29,.65),vec3(.027,.067,.22),night);
        vec3 air=mix(horizon(),zenith*tint,1.-exp(-up*3.6));
        vec3 wisps=mix(vec3(1.1,.97,.81),vec3(.62,.66,.73),density)*tint;
        vec3 color=mix(air,wisps,density*smoothstep(.01,.21,up)*.89);
        color+=tint*(.39*pow(sun,8.)+1.9*pow(sun,120.)+12.*pow(sun,2400.));
        vec3 ground=vec3(.066,.084,.044)*tint*(.48+noise(ray.xz*9.));
        gl_FragColor=vec4(mix(ground,color,smoothstep(-.12,.02,ray.y)),1.);
      }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=2
  return sky
}

// Each row is a closed ring of eroded limestone. Vary the height field,
// fluting and erosion independently to keep adjacent summits distinct.
function ridge(layer,uniforms){
  const noise=new ImprovedNoise()
  const columns=1536, rows=68
  const geo=new T.PlaneGeometry(1,1,columns,rows)
  const points=geo.attributes.position
  const distance=36+layer*19
  for(let i=0;i<=columns;i++){
    const angle=(i%columns)*Math.PI*2/columns
    const x=Math.sin(angle),z=-Math.cos(angle)
    const sample=(scale,y)=>noise.noise(x*scale+7*layer,y+layer*4.1,z*scale)
    const profile=.47+.5*sample(5,1.23)+.32*sample(12,4.1)+.12*sample(34,1.5)
    const height=distance*(.022+.034*layer+.45*T.MathUtils.smoothstep(profile,.21,1.08))
    for(let j=0;j<=rows;j++){
      const t=j/rows
      const erosion=sample(12,5+t*2)*2+sample(39,9+t*4)*.91+sample(96,8+t*7)*.38
      const radius=distance+9*t**3+erosion+4*sample(6,0)
      const summit=height+1.3*sample(73,t*4)+.53*sample(211,t*13)
      points.setXYZ(j*(columns+1)+i,radius*x,-3+(summit+3)*t,radius*z)
    }
  }
  geo.computeVertexNormals()
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,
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
        if(dot(ray,n)>0.)n=-n;
        vec2 p=point.xz+vec2(.27,.46)*point.y;
        float shrubs=detail(p*1.7);
        float cover=smoothstep(.25,.69,n.y+shrubs*.76);
        vec3 cliff=mix(vec3(.26,.236,.19),vec3(.026,.108,.048),cover);
        float sun=max(dot(n,sunDirection),0.);
        vec3 lit=cliff*(.46+sun*1.27)*(.57+shrubs)*tint;
        float mist=exp(-max(point.y,0.)*.14)*(.68+.45*detail(p*.27));
        float fog=1.-exp(-.000174*dot(ray,ray)-mist);
        vec3 blue=mix(vec3(.21,.39,.58)*tint,horizon(),.26+.56*mist);
        gl_FragColor=vec4(mix(lit,blue,fog),1.);
      }`
  })
  return new T.Mesh(geo,material)
}

export function atmosphere(scene,actors,renderer){
  const uniforms={
    sunDirection:{value:new T.Vector3()},tint:{value:new T.Vector3()},night:{value:0}
  }
  const sky=skybox(uniforms)
  scene.add(sky)
  for(let i=0;i<3;i++)scene.add(ridge(i,uniforms))
  // Capture the shader's own radiance for rough and polished surfaces.
  const probe=new T.Scene()
  probe.add(sky.clone())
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
