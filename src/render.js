import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

// Stratified subpixel offsets, measured in physical pixels.
const jitter=[[0,0],[-.375,.125],[.125,.375],[.375,-.125],[-.125,-.375],[-.375,-.375],[.375,.375],[-.125,.125],[.125,-.125]]
function quad(fragmentShader,uniforms,depth=false){
  return new FullScreenQuad(new T.ShaderMaterial({
    uniforms,depthTest:depth,depthWrite:depth,depthFunc:T.AlwaysDepth,
    vertexShader:`varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:'varying vec2 coord;\n'+fragmentShader
  }))
}

export class GardenRenderer {
  constructor(canvas){
    const renderer=this.renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.shadowMap.autoUpdate=false
    renderer.autoClear=false
    const target=(depthBuffer=false)=>new T.WebGLRenderTarget(1,1,{
      type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
      depthBuffer
    })
    this.reflection=target(true)
    this.sample=target(true)
    this.sample.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
    this.canopy=target(true)
    this.canopy.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
    this.history=target()
    this.previous=target()
    this.next=target()
    this.composite=target(true)
    this.blend=quad(`
      uniform sampler2D currentFrame,history,depth;
      // Invalid specular samples at grazing angles must never propagate into
      // adjacent pixels via filtering, bounce samples or the temporal history.
      bool finiteLight(vec3 color){
        return !any(isnan(color)) && !any(isinf(color));
      }
      vec3 surfaceAt(ivec2 pixel){
        vec3 color=texelFetch(currentFrame,pixel,0).rgb;
        if(finiteLight(color))return color;
        ivec2 size=textureSize(currentFrame,0);
        for(int r=1;r<=3;r++){
          ivec2 other=ivec2(pixel.x,(pixel.y+r)%size.y);
          color=texelFetch(currentFrame,other,0).rgb;
          if(finiteLight(color))return color;
        }
        return vec3(.08);
      }
      // Raw perspective depth to camera distance, using the camera clipping range.
      float rangeAt(vec2 p){
        return 6.05 / (110. - texture2D(depth,p).r*109.945);
      }
      uniform vec2 halfFov;
      uniform float phase;
      vec3 positionAt(vec2 uv){
        return vec3((uv*2.-1.)*halfFov,-1.)*rangeAt(uv);
      }
      // Use the shallower gradient on silhouettes to avoid dark halos.
      vec3 tangentAt(vec3 center,vec2 offset){
        vec3 a=positionAt(coord+offset)-center;
        vec3 b=center-positionAt(coord-offset);
        return abs(a.z)<abs(b.z)?a:b;
      }
      vec3 indirect(vec3 base){
        vec3 origin=positionAt(coord);
        if(origin.z< -42.)return base;
        vec2 px=1./vec2(textureSize(depth,0));
        vec3 normal=normalize(cross(tangentAt(origin,vec2(px.x,0.)),tangentAt(origin,vec2(0.,px.y))));
        // Follow the visible horizon along each of six screen-space rays.
        // A farther sample can only add light over a nearer occluder's horizon.
        float angle=phase+fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)))*1.0472;
        vec2 axis=vec2(cos(angle),sin(angle));
        float shade=0.;
        vec3 bounce=vec3(0.);
        float radius=clamp(.65/(-origin.z*halfFov.y*px.y),10.,64.);
        for(int i=0;i<6;i++){
          float horizon=.06;
          for(int stepIndex=1;stepIndex<=5;stepIndex++){
            float t=float(stepIndex)/5.;
            vec2 uv=coord+axis*px*(1.+radius*t*t);
            if(any(notEqual(uv,clamp(uv,0.,1.))))break;
            vec3 delta=positionAt(uv)-origin;
            float distanceToHit=length(delta);
            float elevation=dot(normal,delta)/max(.002,distanceToHit);
            float visible=elevation*(1.-smoothstep(.16,1.27,distanceToHit));
            float arc=max(0.,visible-horizon);
            horizon=max(horizon,visible);
            vec3 incident=textureLod(currentFrame,uv,0.).rgb;
            if(finiteLight(incident))bounce+=arc*clamp(incident,0.,2.5);
          }
          shade+=horizon-.06;
          axis=mat2(.5,.8660254,-.8660254,.5)*axis;
        }
        vec3 reflected=sqrt(max(base,vec3(0.)))*bounce*.079;
        return base*exp(-.257*shade)+reflected;
      }
      uniform float weight;
      void main(){
        ivec2 pixel=ivec2(gl_FragCoord.xy);
        vec3 base=surfaceAt(pixel);
        vec3 lit=indirect(base);
        vec4 current=vec4(finiteLight(lit)?lit:base,float(texelFetch(depth,pixel,0).r<1.));
        gl_FragColor=weight==1.?current:mix(texelFetch(history,pixel,0),current,weight);
      }`,{currentFrame:{value:this.sample.texture},depth:{value:this.sample.depthTexture},history:{value:null},weight:{value:1},halfFov:{value:new T.Vector2()},phase:{value:0}})
    this.weather=quad(`
      uniform sampler2D garden,depth,canopy,leafDepth,history;
      uniform mat4 worldFromClip;
      uniform vec3 mistColor;
      uniform float weight;
      // Anchor the mist to the four walls even while walking out of the gate.
      vec3 valleyMist(vec3 color,float z){
        if(z>=1.)return color;
        vec4 world=worldFromClip*vec4(vec3(coord,z)*2.-1.,1.);
        vec3 p=world.xyz/world.w;
        vec2 beyond=max(abs(p.xz-vec2(0.,2.75))-vec2(11.,13.25),0.);
        float outside=length(beyond);
        if(outside<2.)return color;
        float drift=sin(.39*p.x+.16*p.z)+.52*sin(.72*p.z-.23*p.x);
        float low=1.-smoothstep(2.,10.,p.y+drift);
        float bank=smoothstep(2.,16.,outside+drift*1.3);
        float veil=bank*low*(.63+.32*smoothstep(12.,32.,outside));
        return mix(color,mistColor,veil);
      }
      void main(){
        ivec2 pixel=ivec2(gl_FragCoord.xy);
        vec4 land=texelFetch(garden,pixel,0);
        float z=texelFetch(depth,pixel,0).r;
        float leaf=texelFetch(leafDepth,pixel,0).r;
        vec3 moving=texelFetch(canopy,pixel,0).rgb;
        if(any(isnan(moving))||any(isinf(moving)))moving=land.rgb;
        vec3 color=leaf<z ? moving : land.rgb+(1.-land.a)*moving;
        color=valleyMist(color,min(z,leaf));
        if(weight<1.){
          vec3 last=texelFetch(history,pixel,0).rgb;
          color=mix(last,color,weight);
        }
        gl_FragColor=vec4(color,1.);
      }`,{garden:{value:null},depth:{value:this.sample.depthTexture},canopy:{value:this.canopy.texture},
        leafDepth:{value:this.canopy.depthTexture},history:{value:null},worldFromClip:{value:new T.Matrix4()},
        mistColor:{value:new T.Color()},weight:{value:1}})
    this.restore=quad(`
      uniform sampler2D surface,depth,leafDepth;
      void main(){
        gl_FragColor=texelFetch(surface,ivec2(gl_FragCoord.xy),0);
        gl_FragDepth=min(texture2D(depth,coord).r,texture2D(leafDepth,coord).r);
      }`,{surface:{value:null},depth:{value:this.sample.depthTexture},leafDepth:{value:this.canopy.depthTexture}},true)
    this.display=quad(`
      uniform sampler2D frame;
      void main(){
        vec3 linear=texture2D(frame,coord).rgb;
        vec2 offset=coord-.5;
        linear*=1.13-.68*dot(offset,offset);
        linear=mix(vec3(dot(linear,vec3(.2126,.7152,.0722))),linear,.94);
        linear=pow(max(vec3(0.),linear),vec3(1.076,1.091,1.073));
        // A soft shoulder keeps detail in the paper lanterns and sunlit blossoms.
        vec3 highlights=max(linear-.69,0.);
        linear=min(linear,vec3(.69))+.31*(1.-exp(-highlights/.31));
        gl_FragColor=vec4(linear,1.);
        #include <colorspace_fragment>
      }`,{frame:{value:this.composite.texture}})
    this.resize()
  }
  resize(){
    const limit=this.renderer.capabilities.maxTextureSize
    const scale=Math.min(devicePixelRatio,limit/innerWidth,limit/innerHeight,Math.sqrt(8294400/(innerWidth*innerHeight)))
    const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
    this.renderer.setSize(w,h,false)
    for (const target of [this.sample,this.canopy,this.history,this.previous,this.next,this.composite]) target.setSize(w,h)
    this.reflection.setSize(Math.ceil(w*.78),Math.ceil(h*.78))
    this.reset()
  }
  reset(light=true){
    this.frame=0
    this.windFrame=0
    if(light) this.renderer.shadowMap.needsUpdate=true
  }
  reflect(scene,camera){
    const mirror=camera.clone()
    mirror.layers.enable(1)
    mirror.position.y*=-1
    mirror.rotation.order='YXZ'
    mirror.rotation.x*=-1
    const gl=this.renderer
    gl.setRenderTarget(this.reflection)
    gl.clear()
    gl.clippingPlanes=[new T.Plane(new T.Vector3(0,1,0),.001)]
    gl.render(scene,mirror)
    gl.clippingPlanes=[]
  }
  draw(scene,actors,camera){
    const gl=this.renderer
    if(this.frame===0) this.reflect(scene,camera)
    // Accumulate the stationary garden over successive frames. Keep its
    // depth so swimming fish and petals can cross in front without trails.
    if(this.frame<jitter.length){
      const [x,y]=jitter[this.frame]
      const {width,height}=this.sample
      camera.setViewOffset(width,height,x,y,width,height)
      gl.setRenderTarget(this.sample)
      gl.clear()
      gl.render(scene,camera)
      camera.clearViewOffset()
      const u=this.blend.material.uniforms
      const projection=camera.projectionMatrix.elements
      u.halfFov.value.set(1/projection[0],1/projection[5])
      u.phase.value=this.frame*2.39996
      u.weight.value=1/(++this.frame)
      u.history.value=this.previous.texture
      gl.setRenderTarget(this.next)
      this.blend.render(gl)
      const swap=this.next
      this.next=this.previous
      this.previous=swap
    }
    // Layer 1 keeps the sky and wind moving after static TAA converges.
    // Reuse the spare TAA buffer for a shorter history on moving edges.
    const {width,height}=this.canopy
    const [dx,dy]=jitter[this.windFrame%jitter.length]
    camera.layers.set(1)
    camera.setViewOffset(width,height,dx,dy,width,height)
    gl.setRenderTarget(this.canopy)
    gl.clear()
    gl.render(scene,camera)
    camera.clearViewOffset()
    camera.layers.set(0)
    const weather=this.weather.material.uniforms
    weather.worldFromClip.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    weather.mistColor.value.copy(scene.fog.color).multiplyScalar(.68)
    weather.garden.value=this.previous.texture
    weather.history.value=this.history.texture
    weather.weight.value=1/Math.min(++this.windFrame,3)
    gl.setRenderTarget(this.next)
    this.weather.render(gl)
    const spare=this.history
    this.history=this.next
    this.next=spare
    gl.setRenderTarget(this.composite)
    gl.clear()
    this.restore.material.uniforms.surface.value=this.history.texture
    this.restore.render(gl)
    gl.render(actors,camera)
    gl.setRenderTarget(null)
    this.display.render(gl)
  }
}
