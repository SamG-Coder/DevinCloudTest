import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ThreeJSTreeGen, attachTreeWind } from 'threejs-tree-gen'
import { presets, treeOptions, roundCherryPetals } from './trees.js'

export const rand = T.MathUtils.seededRandom
rand(77)
export const tau = 2 * Math.PI
export const v = (x, y, z) => new T.Vector3(x, y, z)
export const maps = {}
const gltf = new GLTFLoader()
const textures = new T.TextureLoader()
const models = {}

async function loadModel(name){
  const url='./'+name+'.glb'
  if(!import.meta.env.PROD)return gltf.loadAsync(url)
  const response=await fetch(url+'.bin')
  if(!response.ok)throw Error('Cannot load '+name+' ('+response.status+')')
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
  return gltf.parseAsync(await new Response(stream).arrayBuffer(),'./')
}

export async function load() {
  const downloads=[
    ...['pavilion','bridge','lantern','koi','lotus','silk','wall'].map(async name => {
      models[name]=(await loadModel(name)).scene
    }),
    ...['stone','bed','oak','plaster','tile','granite','moss','soil','grain','lily','bloom','spray'].map(async name => {
      const map = await textures.loadAsync('./'+name+'.webp')
      map.colorSpace = T.SRGBColorSpace
      map.wrapS = map.wrapT = T.MirroredRepeatWrapping
      map.anisotropy=['stone','oak','grain','soil','plaster','granite'].includes(name)?8:2
      maps[name] = map
    }),
  ]
  const prepared={}
  if(import.meta.env.PROD){
    for(const type of Object.keys(presets)){
      prepared[type]={}
      for(const kind of ['bark','leaf']){
        const channel=prepared[type][kind]={normal:null,orm:null,albedo:null}
        downloads.push(textures.loadAsync('./'+type+'-'+kind+'.webp').then(map=>{
          map.colorSpace=T.SRGBColorSpace
          map.flipY=false
          if(kind==='bark')map.wrapS=map.wrapT=T.RepeatWrapping
          map.anisotropy=4
          channel.albedo=map
        }))
      }
    }
  }
  // Overlap tree growth with the model transfers. Yield between species so
  // completed requests can be decoded while the other trees are growing.
  const sources={}
  const growTrees=async()=>{
    for(const type of Object.keys(presets)){
      await new Promise(resolve=>setTimeout(resolve,0))
      const options=treeOptions(type)
      sources[type]=new ThreeJSTreeGen(options,prepared[type])
    }
  }
  await Promise.all([...downloads,growTrees()])
  for(const type in sources)prepareTree(type,sources[type])
  for(const name in models) models[name] = prepare(models[name], name)
}

function agedWood(shader){
  shader.uniforms.fibers={value:maps.grain}
  shader.vertexShader='attribute vec3 patina; varying vec3 wear;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nwear=patina;')
  shader.fragmentShader='uniform sampler2D fibers; varying vec3 wear;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 fiber=texture2D(fibers,vMapUv).rgb;
      float grain=clamp(fiber.r*3.3,.07,1.68);
      float polish=wear.x*smoothstep(.14,.51,fiber.g);
      float scratches=wear.x*smoothstep(.24,.51,texture2D(fibers,vMapUv*2.75).r);
      diffuseColor.rgb*=wear.y*mix(1.,grain,wear.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.24,.092),.57*polish+.28*scratches);
    `)
    .replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=clamp(roughness+.19*(.95-grain)+.16*polish,.23,.84);
    `)
}

function dampBridge(shader){
  if(this.name==='Oak')agedWood(shader)
  const varying='varying vec3 pier;\n'
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    pier=position;
  `)
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    float line=pier.y+.014*sin(pier.x*44.+pier.z*9.)+.022*sin(pier.z*26.);
    float moisture=1.-smoothstep(.052,.36,line+diffuseColor.r*.18);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.61,.68,.65),moisture);
    roughnessFactor=mix(roughnessFactor,.31,moisture);
  `)
}

// Bake the Blender part transforms once. Keep material groups so the lantern
// windows, flower whorls and fish markings can be lit independently.
function prepare(source, name) {
  const batches = new Map()
  const group = new T.Group()
  group.name = name
  source.updateMatrixWorld()
  source.traverse(part => {
    if (!part.isMesh) return
    // The perimeter has continuous stonework spanning multiple gate panels.
    if (name==='wall' && /^(Skirting|Threshold)/.test(part.name)) return
    const mat = part.material
    const geo = part.geometry.clone().applyMatrix4(part.matrixWorld)
    for (const key of Object.keys(geo.attributes)) {
      if (!['position','normal'].includes(key)) geo.deleteAttribute(key)
    }
    const pos = geo.attributes.position
    const uv = [], colors = [], patina = []
    const finishes = {
      Granite: 'stone', Lichen: 'stone', Carving: 'stone',
      Tile: 'tile', Ridge: 'tile', Lime: 'plaster',
      Oak: 'oak', Carmine: 'oak', Cedar: 'oak', Heartwood: 'oak',
      'Shadow red': 'oak', Lacquer: 'oak'
    }
    const finish = finishes[mat.name]
    const local = part.geometry.attributes.position
    part.geometry.computeBoundingBox()
    const size = part.geometry.boundingBox.getSize(v())
    const offset = .48*part.position.x + .33*part.position.z
    const rail = /Handrail|Midrail|Arch|Skirting/.test(part.name)
    const plank=part.name.startsWith('Plank')
    const seed=Math.sin(part.position.x*72.83+part.position.y*32.13+part.position.z*17.91)
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i)
      const n=geo.attributes.normal
      if (finish==='oak') {
        // Use the longest local axis of each member, including rotated fretwork.
        const u=local.getX(i), h=local.getY(i), w=local.getZ(i)
        const level=y+.05827*x*x
        const outer=Math.abs(Math.abs(z)-1.02)
        const edge=rail ? T.MathUtils.smoothstep(outer,.04,.07) : 0
        let exposure=.08
        if (part.name.startsWith('Handrail')) exposure=.2+.78*edge
        if (plank) exposure=.11+.63*(1-T.MathUtils.smoothstep(Math.abs(z),.2,.91))
        const joint=rail ? T.MathUtils.smoothstep(Math.abs(x-Math.round(x/.54)*.54),.05,.17) : 1
        const shade=(.78+.22*joint)*(plank ? .91+.19*seed : .98+.09*seed)
        patina.push(exposure,shade,plank?.86:.58)
        if (rail) uv.push(.62*x+seed,1.31*(level+z))
        else if (plank) uv.push(.61*z+seed,x*1.25+seed)
        else if (size.y>Math.max(size.x,size.z)) uv.push(.62*h, u+w+offset)
        else if (size.z>size.x) uv.push(.48*w, u+h+offset)
        else uv.push(.64*u, h+w+offset)
      } else {
        const scale = finish==='plaster' ? .52 : 1.15
        const nx=Math.abs(n.getX(i)), ny=Math.abs(n.getY(i)), nz=Math.abs(n.getZ(i))
        if (ny>nx && ny>nz) uv.push(x*scale,z*scale)
        else uv.push((nx>nz ? z : x)*scale,y*scale)
      }
      if(name==='lotus'){
        const rim = T.MathUtils.smoothstep(Math.hypot(x,z)+y*.86,.1,.21)
        colors.push(1,1-.55*rim,1-.21*rim)
      }
    }
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    if(patina.length) geo.setAttribute('patina',new T.Float32BufferAttribute(patina,3))
    if(colors.length) geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    if(!batches.has(mat)) {
      batches.set(mat,[])
      mat.side=T.FrontSide
      mat.vertexColors=!!colors.length
      if (finish) {
        mat.map=maps[finish]
        mat.bumpMap=mat.map
        mat.bumpScale={stone:.68,oak:.16,tile:.42,plaster:.38}[finish]
        mat.color.multiplyScalar(finish==='stone'? 4.25 : 1.54)
        if (finish==='oak'){
          mat.bumpMap=maps.grain
          mat.bumpScale=.095
          mat.roughness=mat.name==='Lacquer'?.32:.57
          mat.onBeforeCompile=agedWood
        }
        if (finish==='tile') mat.roughness=.4
        if (mat.name==='Carmine') mat.color.setHex(0xb1331b).multiplyScalar(1.5)
        if (mat.name==='Lacquer') mat.color.setHex(0xbd3924).multiplyScalar(1.45)
      }
      if(name==='bridge' && (mat.name==='Oak'||mat.name==='Granite')){
        mat.onBeforeCompile=dampBridge
      }
      if(name==='lotus' && colors.length){
        mat.roughness=.26
        mat.envMapIntensity=1.3
      }
      if(mat.name==='Red silk')mat.emissive.setRGB(.22,.004,.001)
      if(mat.name==='Gilt' || mat.name==='Bronze'){
        mat.metalness=.84
        mat.roughness=mat.name==='Gilt'?.235:.37
        mat.roughnessMap=maps.tile
        mat.bumpMap=maps.tile
        mat.bumpScale=.032
      }
    }
    batches.get(mat).push(geo)
  })
  for (const [mat, parts] of batches) {
    const mesh=new T.Mesh(mergeGeometries(parts),mat)
    mesh.castShadow = name!=='koi'
    mesh.receiveShadow = name!=='koi'
    group.add(mesh)
  }
  return group
}

export function model(name, parent, x, y, z, scale=1, yaw=0) {
  const item=models[name].clone()
  item.position.set(x,y,z)
  item.scale.setScalar(scale)
  item.rotation.y=yaw
  parent.add(item)
  return item
}

// Two-sided transmission through the thinner edges of sunlit foliage.
export function transmitLeaves(shader){
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      vec3 leafNormal=normal;
      normal=normalize(normal*.78+(viewMatrix*vec4(0.,.71,0.,0.)).xyz);
    `)
    .replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        vec3 sunDir=directionalLights[0].direction;
        float back=clamp(-dot(leafNormal,sunDir),0.,1.);
        float thin=pow(1.-abs(dot(leafNormal,normalize(vViewPosition))),2.);
        outgoingLight+=diffuseColor.rgb*directionalLights[0].color
          *vec3(1.,.84,.58)*(.069*back+.043*thin);
      #endif
      #include <opaque_fragment>
    `)
}
const trees=new Map()
const breezes=[]
function prepareTree(type,source){
  const tree=new T.Group()
  tree.add(...source.children.slice())
  tree.scale.setScalar(1/source.recipe.height)
  for(const part of tree.children){
    const foliage=part.name==='leaf'
    const albedo=source.maps[part.name].albedo
    part.material=new T.MeshLambertMaterial({
      map:albedo,
      vertexColors:true,
      side:foliage?T.DoubleSide:T.FrontSide,
      alphaTest:foliage?.43:0
    })
    if(!foliage)continue
    if(type==='cherry')roundCherryPetals(part.geometry)
    part.layers.set(1)
    const wind=attachTreeWind(part,{height:source.recipe.height})
    const sway=part.material.onBeforeCompile
    part.material.onBeforeCompile=function(shader,renderer){
      sway.call(this,shader,renderer)
      transmitLeaves(shader)
    }
    breezes.push({wind,strength:type==='willow'?.276:.168})
  }
  trees.set(type,tree)
}

export function breeze(time){
  for(const {wind,strength} of breezes){
    wind.update(time,strength,{direction:26,speed:.72,flutter:.72})
  }
}

export function plant(scene,type,x,y,z,size,rotation=0) {
  const tree=trees.get(type).clone()
  tree.name=presets[type].species
  tree.position.set(x,y,z)
  tree.scale.multiplyScalar(size)
  tree.rotation.y=rotation
  tree.userData.kind=type
  scene.add(tree)
  return tree
}
