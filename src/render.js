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
    this.previous=target()
    this.next=target()
    this.composite=target(true)
    this.blend=quad(`
      uniform sampler2D currentFrame,history,depth;
      // Raw perspective depth to camera distance, using the camera clipping range.
      float rangeAt(vec2 p){
        return 6.05 / (110. - texture2D(depth,p).r*109.945);
      }
      float occlusion(){
        float z=rangeAt(coord);
        if(z>45.)return 1.;
        vec2 px=1./vec2(textureSize(depth,0));
        vec2 axis=vec2(.83,.55);
        float shade=0.;
        for(int i=1;i<=9;i++){
          axis=mat2(-.737,.676,-.676,-.737)*axis;
          vec2 delta=axis*px*float(i)*2.4;
          float a=z-rangeAt(coord+delta);
          float b=z-rangeAt(coord-delta);
          // Symmetric pairs cancel flat slopes and fall off in world units.
          float width=.018*z*float(i);
          float contribution=clamp((a+b-.009)/(width+.001),0.,1.);
          shade+=contribution*(1.-smoothstep(.18,1.6,max(abs(a),abs(b))));
        }
        return 1.-.57*shade/9.;
      }
      uniform float weight;
      void main(){
        vec4 current=texture2D(currentFrame,coord);
        current.rgb*=occlusion();
        gl_FragColor=weight==1.?current:mix(texture2D(history,coord),current,weight);
      }`,{currentFrame:{value:this.sample.texture},depth:{value:this.sample.depthTexture},history:{value:null},weight:{value:1}})
    this.restore=quad(`
      uniform sampler2D surface,depth;
      void main(){
        gl_FragColor=texture2D(surface,coord);
        gl_FragDepth=texture2D(depth,coord).r;
      }`,{surface:{value:null},depth:{value:this.sample.depthTexture}},true)
    this.display=quad(`
      uniform sampler2D frame;
      void main(){
        vec3 linear=texture2D(frame,coord).rgb;
        vec2 offset=coord-.5;
        linear*=1.06-.62*dot(offset,offset);
        linear=mix(vec3(dot(linear,vec3(.2126,.7152,.0722))),linear,.94);
        linear=pow(max(vec3(0.),linear),vec3(1.055,1.045,1.021));
        // A soft shoulder keeps detail in the paper lanterns and sunlit blossoms.
        vec3 highlights=max(linear-.69,0.);
        linear=min(linear,vec3(.69))+.31*(1.-exp(-highlights/.31));
        gl_FragColor=vec4(linear,1.);
        #include <colorspace_fragment>
      }`,{frame:{value:this.composite.texture}})
    this.resize()
  }
  resize(){
    const scale=Math.min(devicePixelRatio,1.65,1920/innerWidth,1550/innerHeight)
    const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
    this.renderer.setSize(w,h,false)
    for (const target of [this.sample,this.previous,this.next,this.composite]) target.setSize(w,h)
    this.reflection.setSize(Math.ceil(w*.55),Math.ceil(h*.55))
    this.reset()
  }
  reset(light=true){
    this.frame=0
    if(light) this.renderer.shadowMap.needsUpdate=true
  }
  reflect(scene,camera){
    const mirror=camera.clone()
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
      u.weight.value=1/(++this.frame)
      u.history.value=this.previous.texture
      gl.setRenderTarget(this.next)
      this.blend.render(gl)
      const swap=this.next
      this.next=this.previous
      this.previous=swap
    }
    gl.setRenderTarget(this.composite)
    gl.clear()
    this.restore.material.uniforms.surface.value=this.previous.texture
    this.restore.render(gl)
    gl.render(actors,camera)
    gl.setRenderTarget(null)
    this.display.render(gl)
  }
}
