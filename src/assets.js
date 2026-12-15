import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ThreeJSTreeGen } from 'threejs-tree-gen'

export const rand = T.MathUtils.seededRandom
rand(77)
export const tau = 2 * Math.PI
export const v = (x, y, z) => new T.Vector3(x, y, z)
export const maps = {}
const gltf = new GLTFLoader()
const textures = new T.TextureLoader()
const models = {}

export async function load() {
  await Promise.all([
    ...['stone','bed','oak','plaster','tile','granite','moss','karst','lily','sakura','bloom','spray'].map(async name => {
      const map = await textures.loadAsync('./'+name+'.webp')
      map.colorSpace = T.SRGBColorSpace
      map.wrapS = map.wrapT = T.MirroredRepeatWrapping
      map.anisotropy=['stone','oak','plaster','granite'].includes(name)?4:1
      maps[name] = map
    }),
    ...['bridge','lantern','koi','lotus','pavilion','silk','wall'].map(async name => {
      models[name] = (await gltf.loadAsync('./'+name+'.glb')).scene
    })
  ])
  for(const name in models) models[name] = prepare(models[name], name)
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
    const mat = part.material
    const geo = part.geometry.clone().applyMatrix4(part.matrixWorld)
    for (const key of Object.keys(geo.attributes)) {
      if (!['position','normal'].includes(key)) geo.deleteAttribute(key)
    }
    const pos = geo.attributes.position
    const uv = [], colors = []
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
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i)
      const n=geo.attributes.normal
      if (finish==='oak') {
        // Use the longest local axis of each member, including rotated fretwork.
        const u=local.getX(i), h=local.getY(i), w=local.getZ(i)
        if (rail) uv.push(.47*x, y+.05827*x*x+z)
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
        if (mat.name==='Carmine') mat.color.setHex(0xb1331b).multiplyScalar(1.5)
        if (mat.name==='Lacquer') mat.color.setHex(0xbd3924).multiplyScalar(1.45)
      }
      if(mat.name==='Red silk')mat.emissive.setRGB(.22,.004,.001)
      if(mat.name==='Gilt') mat.emissive.setRGB(.12,.055,.008)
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

const presets = {
  willow:{species:'Weeping Willow',seed:761,leaf:'#668743',tips:'#c6d865'},
  cherry:{species:'Cherry Bloom',seed:984,leaf:'#f786ad',tips:'#fff1f0',leafSize:.19,spread:.68,bark:'#533432'},
  pine:{species:'Japanese Black Pine',seed:103,leaf:'#204c3f',tips:'#86a944',leafSize:.23},
  maple:{species:'Japanese Maple',seed:456,leaf:'#b9180b',tips:'#ff7023',leafSize:.2},
  lime:{species:'Japanese Maple',seed:91,leaf:'#478327',tips:'#c8df45',leafSize:.2},
}
const trees=new Map()
export function plant(scene,type,x,y,z,size,rotation=0) {
  if(!trees.has(type)){
    const source=new ThreeJSTreeGen({...presets[type],detail:'closeup',resolution:1024,barkResolution:1024})
    const tree=new T.Group()
    tree.add(...source.children.slice())
    tree.scale.setScalar(1/source.recipe.height)
      for(const part of tree.children) {
        const foliage=part.name==='leaf'
        part.material=new T.MeshLambertMaterial({
          map:foliage&&type==='cherry'?maps.sakura:part.material.map,
          vertexColors:true,
          side:foliage?T.DoubleSide:T.FrontSide,
          alphaTest:foliage?.34:0
        })
        if(foliage){
          if(type==='cherry'){
            part.material.color.setRGB(1.76,1.39,1.67)
            part.material.emissive.setRGB(.051,.018,.023)
          }
          part.material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace(
              '#include <normal_fragment_begin>',
              '#include <normal_fragment_begin>\n normal = normalize(normal*.7 + (viewMatrix*vec4(0.,.8,0.,0.)).xyz);')
          }
        }
        part.castShadow=true
        part.receiveShadow=true
      }
    trees.set(type,tree)
  }
  const tree=trees.get(type).clone()
  tree.name=presets[type].species
  tree.position.set(x,y,z)
  tree.scale.multiplyScalar(size)
  tree.rotation.y=rotation
  tree.userData.kind=type
  scene.add(tree)
  return tree
}
