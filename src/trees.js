import { BufferAttribute, Vector3 } from 'three'

export const presets = {
  willow:{species:'Weeping Willow',seed:761,leaf:'#668743',tips:'#c6d865'},
  cherry:{species:'Cherry Bloom',seed:984,leaf:'#79914a',tips:'#ff9fb8',leafSize:.16,spread:.68,bark:'#533432'},
  pine:{species:'Japanese Black Pine',seed:103,leaf:'#204c3f',tips:'#86a944',leafSize:.23},
  maple:{species:'Japanese Maple',seed:456,leaf:'#b9180b',tips:'#ff7023',leafSize:.2},
  lime:{species:'Japanese Maple',seed:91,leaf:'#478327',tips:'#c8df45',leafSize:.2},
}

export function treeOptions(type){
  return {...presets[type],detail:'closeup',resolution:1024,barkResolution:1024}
}

// ProcThreeTree 2.14 keeps its detailed inspection sprays first. The remaining
// flowers each have a stem, five kite-shaped petals and a pollen tube. Refine
// only those petals, using their own attachment points, tint and wind phase.
export function roundCherryPetals(geometry){
  const triangles=geometry.userData.organTriangles
  const trianglesPerFlower=22
  if(!triangles || triangles%trianglesPerFlower)return
  const flowers=triangles/trianglesPerFlower
  const indices=geometry.index.array
  const start=indices.length-3*triangles
  const source=geometry.attributes
  const contour=[
    [0,0],[-.54,.29],[-.92,.56],[-1,.76],[-.83,.92],[-.42,1],
    [0,.92],[.42,1],[.83,.92],[1,.76],[.92,.56],[.54,.29]
  ]
  const count=contour.length
  const vertexCount=source.position.count+flowers*5*(count+1)
  const attributes={}
  for(const [name,attribute] of Object.entries(source)){
    const array=new attribute.array.constructor(vertexCount*attribute.itemSize)
    array.set(attribute.array)
    attributes[name]=new BufferAttribute(array,attribute.itemSize,attribute.normalized)
  }
  const {position,normal,color,uv,wind}=attributes
  const refined=new Uint32Array(start+flowers*(36+5*count*3))
  refined.set(indices.subarray(0,start))
  let cursor=start,vertex=source.position.count
  const base=new Vector3(),length=new Vector3(),across=new Vector3(),face=new Vector3()
  const point=new Vector3(),direction=new Vector3()
  function addPetal(root){
    base.fromBufferAttribute(source.position,root)
    length.fromBufferAttribute(source.position,root+2).sub(base)
    across.fromBufferAttribute(source.position,root+3)
      .sub(point.fromBufferAttribute(source.position,root+1)).multiplyScalar(.49)
    face.crossVectors(length,across).normalize()
    const span=length.length()
    const tint=.12+.27*source.wind.getY(root)
    const center=vertex
    for(let i=-1;i<count;i++){
      const [x,t]=i<0?[0,.55]:contour[i]
      const cup=.113*x*x+.11*t*(t-1)
      point.copy(base).addScaledVector(length,t).addScaledVector(across,x).addScaledVector(face,span*cup)
      direction.copy(face).addScaledVector(across,-.85*x/span).addScaledVector(length,(.11-.22*t)/span).normalize()
      position.setXYZ(vertex,point.x,point.y,point.z)
      normal.setXYZ(vertex,direction.x,direction.y,direction.z)
      uv.setXY(vertex,.875+.029*x,.54+.084*t)
      const red=source.color.getX(root+2)
      const pale=t*tint
      color.setXYZ(vertex,red*(.76+.32*t),red*(.12+.27*t+pale),red*(.23+.26*t+pale))
      wind.copyAt(vertex,source.wind,root)
      wind.setX(vertex,source.wind.getX(root)*(1-t)+source.wind.getX(root+2)*t)
      if(i>=0){
        refined[cursor++]=center
        refined[cursor++]=vertex
        refined[cursor++]=center+1+(i+1)%count
      }
      vertex++
    }
  }
  for(let offset=start;offset<indices.length;offset+=trianglesPerFlower*3){
    refined.set(indices.subarray(offset,offset+18),cursor)
    cursor+=18
    for(let i=0;i<5;i++)addPetal(indices[offset+18+6*i])
    refined.set(indices.subarray(offset+48,offset+66),cursor)
    cursor+=18
  }
  for(const [name,attribute] of Object.entries(attributes))geometry.setAttribute(name,attribute)
  geometry.setIndex(new BufferAttribute(refined,1))
  geometry.computeBoundingSphere()
}
