import * as T from 'three'
import {rand, tau, v} from './assets.js'

// A shallow central fold and raised tips keep the blades clear of the surface.
function fallenLeaf(kind) {
  const maple=kind==='maple'
  const petal=kind==='cherry'
  const width={pine:.022,willow:.107,cherry:.36,maple:.49}[kind]
  const geometry=new T.PlaneGeometry(1,1,8,24)
  const points=geometry.attributes.position
  const colors=[]
  for(let i=0;i<points.count;i++){
    const u=points.getX(i)*2, t=points.getY(i)+.5
    let spread=Math.sin(Math.PI*t)**.75
    if(maple){
      const lobes=Math.max(0,Math.cos(6*Math.PI*(t-.49)))
      spread=t<.19?.022:spread*(.38+.6*lobes**2)
    }
    if(petal) spread=Math.sqrt(spread)*(.46+.91*t)
    const curl=.05*u*u*spread+.17*(t-.42)**2
    const notch=petal?.09*t**6*(1-u*u):0
    points.setXYZ(i,width*u*spread,curl,t-.5-notch)
    const light=.77+.26*t+(u===0?.27:0)
    colors.push(light,light,light)
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return geometry
}

const species={
  cherry:[.042,0xf7afb9,0xffded5,0xde8989],
  maple:[.115,0xa63213,0xe85e1f,0xba4817],
  lime:[.102,0xada831,0x9d6424,0xd39832],
  willow:[.135,0x8d8229,0xac8522,0x6d7826],
  pine:[.129,0x895620,0xbd8a40,0x865626]
}

export function scatterLitter(scene,surfaces,trees){
  const groups=new Map()
  const up=v(0,1,0), a=v(), b=v(), c=v(), normal=v(), point=v()
  const transform=new T.Object3D()
  const matrix=new T.Matrix4()
  function place(){
    let closest=Infinity, kind
    for(const tree of trees){
      const dx=tree.position.x-point.x, dz=tree.position.z-point.z
      const distance=dx*dx+dz*dz
      if(distance<closest){
        kind=tree.userData.kind
        closest=distance
      }
    }
    if(rand()>Math.exp(-closest*.083))return
    const [size,...colors]=species[kind]
    if(kind==='lime')kind='maple'
    transform.position.copy(point).addScaledVector(normal,.0018)
    transform.quaternion.setFromUnitVectors(up,normal)
    transform.rotateY(rand()*tau)
    transform.scale.setScalar(size*(.62+.77*rand()))
    transform.updateMatrix()
    if(!groups.has(kind))groups.set(kind,[])
    groups.get(kind).push([transform.matrix.clone(),colors[Math.floor(rand()*colors.length)]])
  }
  // Weight each triangle by projected area. Use the transformed face normal
  // so even the leaning, nonuniformly scaled stones catch fallen petals.
  for(const mesh of surfaces){
    const {index,attributes:{position}}=mesh.geometry
    const density=!index?5:mesh.isInstancedMesh?32:15
    for(let j=0;j<(mesh.count??1);j++){
      if(mesh.isInstancedMesh)mesh.getMatrixAt(j,matrix)
      else matrix.copy(mesh.matrix)
      for(let i=0;i<(index??position).count;i+=3){
        a.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(matrix)
        if(a.y<.025 || Math.abs(a.x)>11 || a.z>16 || a.z< -16)continue
        b.fromBufferAttribute(position,index?index.getX(i+1):i+1).applyMatrix4(matrix).sub(a)
        c.fromBufferAttribute(position,index?index.getX(i+2):i+2).applyMatrix4(matrix).sub(a)
        normal.crossVectors(b,c)
        if(normal.y<=0 || rand()>normal.y*.5*density)continue
        if(normal.normalize().y<.76)continue
        const u=Math.sqrt(rand()), w=rand()*u
        point.copy(a).addScaledVector(b,u-w).addScaledVector(c,w)
        place()
      }
    }
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.56})
  for(const [kind,items] of groups){
    const leaves=new T.InstancedMesh(fallenLeaf(kind),material,items.length)
    leaves.name=kind+' litter'
    items.forEach(([matrix,color],i)=>{
      leaves.setMatrixAt(i,matrix)
      leaves.setColorAt(i,new T.Color(color))
    })
    leaves.receiveShadow=true
    leaves.castShadow=true
    scene.add(leaves)
  }
}
