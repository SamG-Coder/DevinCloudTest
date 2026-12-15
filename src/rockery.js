import * as T from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {maps, v} from './assets.js'

const {sin,cos,abs,max,pow}=Math

// World-space value noise, faded out below the projected pixel footprint.
export const mineralNoise=`
  float gritHash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float grit(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    float h=mix(mix(gritHash(i),gritHash(i+vec2(1,0)),f.x),
                mix(gritHash(i+vec2(0,1)),gritHash(i+1.),f.x),f.y);
    return (h-.5)*(1.-smoothstep(.42,1.4,length(fwidth(p))));
  }
  float sediment(vec2 p){
    return .44*grit(p*1.73)+.32*grit(p*9.3)+.38*grit(p*87.);
  }
`

// Intersect sloping cleavage planes, then erode the exposed edges in
// progressively finer bands. The last profile is a level lantern footing.
export function rockShape(seed, level=false){
  const facets=new T.BoxGeometry(2,2,2,21,21,21)
  facets.deleteAttribute('uv')
  facets.deleteAttribute('normal')
  const geo=mergeVertices(facets)
  geo.clearGroups()
  const points=geo.attributes.position
  const ray=v()
  for(let i=0;i<points.count;i++){
    ray.fromBufferAttribute(points,i).normalize()
    const {x,y,z}=ray
    const planes=[
      abs(x+.18*sin(seed)*y+.17*z),
      abs(z-.24*cos(seed)*x+.15*y),
      (x+z*.76+y*.32)*(.69+.16*cos(seed)),
      (-x+z*.57+.5*y)*.8,
      (-z+.75*y-.39*x)*(.7+.09*sin(seed)),
      (x-.93*z)*.66,
      level?abs(y):abs(y+.24*x*cos(seed)+.28*z*sin(seed))
    ]
    const radius=1/max(...planes)
    const u=x*radius, h=y*radius, w=z*radius
    const fold=.2*sin(4*u+seed)+.14*sin(5*w)
    const fault=pow(.5+.5*sin(11*(h+.27*u+fold)+seed),9)
    const edge=.072*sin(6*u+seed)*cos(5*w-4*h)+.042*sin(13*w+8*u+5*h+seed)
    const chips=.028*cos(29*u+17*w+seed)*sin(21*h-9*w)
    const wear=edge+chips-.095*fault
    const top=level?0:wear*.63
    points.setXYZ(i,u*(1+wear),h*(1+top),w*(1+wear))
  }
  geo.computeVertexNormals()
  return geo
}

// Sample in metres so mineral veins retain their scale on every face,
// including the steep cuts and submerged parts of the bank.
export function rockMaterial(){
  const material=new T.MeshStandardMaterial({roughness:.86})
  material.onBeforeCompile=shader=>{
    shader.uniforms.mineral={value:maps.granite}
    shader.uniforms.moss={value:maps.moss}
    const varyings='varying vec3 stonePoint,stoneNormal;\n'
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <project_vertex>',`
      stonePoint=(instanceMatrix*vec4(position,1.)).xyz;
      stoneNormal=normalize(transformedNormal*mat3(viewMatrix));
      #include <project_vertex>`)
    shader.fragmentShader=varyings+mineralNoise+'uniform sampler2D mineral,moss;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 p=stonePoint*.78;
        vec3 a=pow(abs(normalize(stoneNormal)),vec3(5.));
        a/=a.x+a.y+a.z;
        vec3 rock=texture2D(mineral,p.zy).rgb*a.x
                 +texture2D(mineral,p.xz).rgb*a.y
                 +texture2D(mineral,p.xy).rgb*a.z;
        vec2 strata=stonePoint.xz+vec2(.48,-.81)*stonePoint.y;
        float grain=sediment(strata);
        vec3 lichen=texture2D(moss,p.xz*.83+p.y*.34+grain*.022).rgb;
        float up=stoneNormal.y+lichen.g*2.1-rock.r*.5+grain;
        float wet=1.-smoothstep(.036,.32,stonePoint.y+.24*grain+.16*rock.g);
        float growth=smoothstep(.78,1.32,up)*smoothstep(.02,.35,stonePoint.y);
        diffuseColor.rgb*=mix(rock*1.54,lichen*1.45,growth)*(1.+grain)*(1.-.57*wet);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=mix(roughness,.15+.2*rock.r,wet);
      `)
      .replace('#include <normal_fragment_maps>',`
        float relief=dot(diffuseColor.rgb,vec3(.3,.55,.15));
        normal=normalize(normal-vec3(dFdx(relief),dFdy(relief),0.)*.85);
      `)
  }
  return material
}
