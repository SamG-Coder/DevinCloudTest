import * as T from 'three'
import {v} from './assets.js'

export const views=[
  ['Jade Garden',[2.68,3.21,12.7],[0,1.93,0],46],
  ['Koi Pond',[.68,2.6,7.31],[0,.06,4.22],54],
  ['Red Bridge',[1.65,3.36,.07],[-4.48,2.07,1.31],63],
  ['Lake Pavilion',[.12,2.32,-1.69],[-3.3,2.8,-6.36],64],
  ['Moon Gate',[1.3,2.38,-4.64],[1.8,2.39,-10.5],50]
]

export function pose(camera,index,azimuth=0,elevation=0,zoom=1){
  const [,from,to,fov]=views[index]
  const target=v(...to)
  const offset=new T.Spherical().setFromVector3(v(...from).sub(target))
  offset.theta+=azimuth
  offset.phi=T.MathUtils.clamp(offset.phi+elevation,.13,1.64)
  camera.position.setFromSpherical(offset).add(target)
  camera.position.y=Math.max(index===2?2.26:1.1,camera.position.y)
  camera.lookAt(target)
  camera.aspect=innerWidth/innerHeight
  const ratio=Math.max(1,Math.min(1.7,1.33/camera.aspect))
  camera.fov=T.MathUtils.clamp(2*Math.atan(Math.tan(fov*Math.PI/360)*ratio/zoom)*180/Math.PI,19,84)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
