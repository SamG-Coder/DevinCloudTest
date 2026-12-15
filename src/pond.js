import * as T from 'three'
import { schoolMotion } from './school.js'
import { v, rand, model } from './assets.js'

function water(actors, reflection) {
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{mirror:{value:reflection.texture},time:{value:0},mood:{value:0},rings:{value:Array.from({length:6},()=>v(0,0,-10))}},
    vertexShader:`varying vec3 world;
    varying vec4 clip;
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      clip=projectionMatrix*viewMatrix*vec4(world,1.);
      gl_Position=clip;
    }`,
    fragmentShader:`varying vec3 world;
    varying vec4 clip;
    uniform sampler2D mirror;
    uniform float time, mood;
    uniform vec3 rings[6];
    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 a=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
    }
    void main(){
      vec2 p=world.xz;
      vec2 q=p*vec2(6.,31.);
      float r=noise(q+time*.42)+noise(q*2.4-time*.48)*.36;
      float wave=noise(q*.37-time*.29)+.48*r;
      vec2 offset=vec2(r-.68,wave-.825)*vec2(.009,.048);
      float foam=0.;
      for(int i=0;i<6;i++){
        float age=time-rings[i].z;
        vec2 delta=p-rings[i].xy;
        float d=length(delta);
        float crest=d-age*.54;
        float ring=sin(crest*86.)*exp(-98.*crest*crest)*(1.-smoothstep(.05,1.84,age));
        offset+=delta/(d+.001)*ring*.008;
        foam+=pow(max(0.,ring),4.)*.021;
      }
      vec2 uv=clip.xy/clip.w*.5+.5;
      vec3 view=normalize(cameraPosition-world);
      vec3 reflection=texture2D(mirror,clamp(vec2(uv.x,1.-uv.y)+offset,.002,.998)).rgb;
      if(any(isnan(reflection)) || any(isinf(reflection)))reflection=vec3(.09,.12,.11);
      float fresnel=.18+.64*pow(1.-view.y,1.55);
      vec3 deep=vec3(.008,.057,.046);
      if(mood==1.) deep=vec3(.037,.128,.16);
      if(mood==2.) deep=vec3(.007,.057,.088);
      vec3 surface=mix(deep,reflection*vec3(1.03,.94,.83),fresnel);
      float sparkle=smoothstep(1.21,1.36,r)*(.35+.65*noise(p*2.));
      surface+=(foam+sparkle)*vec3(1.2,1.11,.83)*(mood==2.?.33:1.);
      gl_FragColor=vec4(surface,clamp(.31+fresnel*.78+foam,.3,.93));
    }`
  })
  const plane=new T.Mesh(new T.PlaneGeometry(24,24),material)
  plane.rotation.x=-Math.PI/2
  plane.renderOrder=1
  actors.add(plane)
  return plane
}

export function pond(actors,reflection){
  const surface=water(actors,reflection)
  const u=surface.material.uniforms
  const school=schoolMotion()
  const bodies=school.fish.map(f=>{
    const koi=model('koi',actors,0,0,0,f.size)
    const swim={value:new T.Vector4()}
    for(const part of koi.children){
      const mat=part.material=part.material.clone()
      const skin=['Cinnabar','Porcelain'].includes(mat.name)
      mat.customProgramCacheKey=()=>skin?'koi-skin':'koi-fins'
      mat.roughness=.32
      mat.onBeforeCompile=shader=>{
        shader.uniforms.swim=swim
        const header='uniform vec4 swim; varying vec3 body,spine; varying float fishHeight;\n'
        shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          body=position;
          spine=normalMatrix*vec3(1.,0.,0.);
          fishHeight=(modelMatrix*vec4(position,1.)).y;
          float tail=pow(max(0.,.35-position.x),2.);
          float stroke=sin(swim.x+7.5*position.x);
          transformed.z+=swim.y*stroke*tail;
          transformed.y+=.038*stroke*smoothstep(.105,.18,abs(position.z));
          float lips=smoothstep(.325,.37,position.x);
          transformed.y+=swim.z*lips*(.021+.31*(position.y+.024));
          transformed.z*=1.+.23*lips*swim.z;
        `)
        shader.fragmentShader=header+shader.fragmentShader
        if(skin) shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          // Broken, individually placed red and gold islands on pearly scales.
          float seed=swim.w*4.73;
          vec2 p=body.xz+vec2(.009*sin(131.*body.z+seed),.008*sin(122.*body.x));
          float spot=0.;
          p.x+=.023*sin(p.y*35.+seed);
          for(int k=0;k<5;k++){
            float j=float(k);
            vec2 center=vec2(.278-j*.131+.049*sin(j*9.+seed),.078*sin(seed+4.*j));
            vec2 size=vec2(.089+.044*cos(seed+8.*j),.067+.031*sin(seed+9.*j));
            spot=max(spot,1.-length((p-center)/size));
          }
          vec3 accent=mod(swim.w,3.)<.5 ? vec3(1.,.38,.025) : vec3(.99,.047,.008);
          vec3 base=swim.w==4. ?vec3(1.,.62,.085):vec3(1.,.91,.72);
          float red=smoothstep(.02,.095,spot)*smoothstep(-.074,.018,body.y);
          // Wrap staggered rows around the flanks, leaving the head smooth.
          vec2 scales=vec2(body.x*49.,atan(body.z,body.y+.002)*5.093);
          float visibility=1.-smoothstep(.55,1.85,length(fwidth(scales)));
          float coverage=smoothstep(-.35,-.22,body.x)*(1.-smoothstep(.17,.23,body.x));
          scales.x+=.5*mod(floor(scales.y),2.);
          vec2 cell=fract(scales)-.5;
          float arc=fract(scales.x-.66*cell.y*cell.y);
          float facet=fract(sin(dot(floor(scales),vec2(71.39,13.77)))*1637.43);
          float seam=smoothstep(.77,1.,arc);
          diffuseColor.rgb=mix(base,accent,red)*(1.+coverage*visibility*(.13*facet-.24*seam));
        `)
        if(skin)shader.fragmentShader=shader.fragmentShader
          .replace('#include <roughnessmap_fragment>',`
            float roughnessFactor=mix(.35,.14+.15*facet,coverage*visibility);
          `)
          .replace('#include <normal_fragment_maps>',`
            vec3 across=normalize(cross(normal,spine));
            vec3 along=cross(across,normal);
            vec3 tilt=along*(.31*(arc-.5)+.18*(facet-.5))+across*.43*cell.y;
            normal=normalize(normal+tilt*visibility*coverage);
          `)
          .replace('#include <opaque_fragment>',`
            #if NUM_DIR_LIGHTS > 0
              vec3 halfVector=normalize(directionalLights[0].direction+normalize(vViewPosition));
              float flash=pow(max(dot(normal,halfVector),0.),58.);
              outgoingLight+=directionalLights[0].color*flash*coverage*(.19+facet*.84*visibility);
            #endif
            #include <opaque_fragment>
          `)
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float height=fishHeight;
          float veil=smoothstep(-.58,.02,height);
          float glint=pow(.5+.5*sin(51.*body.x+sin(44.*body.z)+swim.x*.32),8.);
          outgoingLight*=vec3(.19,.47,.41)+vec3(1.33,.69,.64)*veil+glint*.15;
          #include <opaque_fragment>
        `)
      }
    }
    return {koi,swim}
  })
  let next=0
  function ripple(x,z,time){
    u.rings.value[next].set(x,z,time)
    next=(next+1)%u.rings.value.length
  }
  function feed(point,time){
    ripple(point.x,point.z,time)
    school.feed(point,time)
  }
  function update(time,dt,mood){
    u.time.value=time
    u.mood.value=mood
    const steps=Math.max(1,Math.ceil(dt*60))
    for(let i=1;i<=steps;i++)school.step(time-dt+i*dt/steps,dt/steps,ripple)
    school.fish.forEach(f=>{
      const {koi,swim}=bodies[f.id]
      koi.position.copy(f.position)
      koi.rotation.set(f.bank,f.yaw,f.pitch,'YZX')
      swim.value.set(f.beat,.06+.14*f.velocity.length(),f.sip,f.id)
    })
  }
  return {surface,feed,update}
}

export function fallingPetals(scene){
  const count=195
  const shape=new T.SphereGeometry(1,16,10)
  const petal=new T.MeshBasicMaterial({color:0xffcddd})
  const mesh=new T.InstancedMesh(shape,petal,count)
  mesh.frustumCulled=false
  scene.add(mesh)
  const dummy=new T.Object3D()
  const seeds=Array.from({length:count},()=>v(rand()*16-8,rand()*9,rand()*14-6))
  let burst=-10
  const origin=v()
  function shake(tree,time){
    burst=time
    origin.copy(tree.position)
  }
  function update(time,mood){
    petal.color.set([0xffc6dc,0xffab89,0xffe08e][mood])
    for(let i=0;i<count;i++){
      const seed=seeds[i]
      const t=time*(.46+i%7*.059)
      let y=T.MathUtils.euclideanModulo(seed.y-t,9)
      const x=seed.x+Math.cos(t+i)*.61
      dummy.position.set(x,y,seed.z+.45*Math.sin(t))
      if(i>100&&time-burst<6) {
        const age=time-burst
        dummy.position.set(origin.x+seed.x*.35+age*.42,origin.y+4+seed.y*.23-age*1.1,origin.z+seed.z*.42)
      }
      dummy.rotation.set(t*2.1+i,i+t,t*2.36)
      dummy.scale.set(.024,.005,.014)
      dummy.updateMatrix()
      mesh.setMatrixAt(i,dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
  return {update,shake}
}
